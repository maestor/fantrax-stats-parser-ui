import { fireEvent, render, screen, within } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import type { ApiParams } from '@services/api.service';

import { AppComponent } from '../app.component';
import {
  closeDashboardSettingsDrawer,
  getBehaviorTestConfig,
  openDashboardSettingsDrawer,
  polyfillJsdom,
  polyfillMatchMedia,
  seedLocalStorage,
  slicedGoalies,
  waitForBehaviorAssertion,
} from '../testing/behavior-test-utils';
describe('Dashboard goalie stats — desktop user flow', { timeout: 60_000 }, () => {
  beforeEach(() => {
    polyfillJsdom();
    polyfillMatchMedia();
    seedLocalStorage();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('supports a goalie-only stats flow from page filters to the player card graphs tab', async () => {
    const getGoalieData = vi.fn(({ reportType, season }: ApiParams) =>
      reportType === 'playoffs' && season === undefined
        ? throwError(() => new Error('Goalie stats unavailable'))
        : of(slicedGoalies),
    );
    const { fixture } = await render(
      AppComponent,
      getBehaviorTestConfig({ isMobile: false, getGoalieData })
    );

    const goalieStatsTab = await screen.findByRole(
      'tab',
      { name: 'link.goalieStats' },
      { timeout: 5000 }
    );
    fireEvent.click(goalieStatsTab);

    const goalieName = slicedGoalies[0].name;
    await screen.findByText(goalieName, {}, { timeout: 5000 });
    expect(screen.queryByRole('columnheader', { name: /tableColumnShort\.gaa/ })).not.toBeInTheDocument();
    await openDashboardSettingsDrawer();

    expect(screen.queryByText('positionFilter.label')).not.toBeInTheDocument();

    const reportCombobox = screen.getByRole('combobox', { name: /reportType\.selector/ });
    fireEvent.click(reportCombobox);
    fireEvent.click(await screen.findByRole('option', { name: 'reportType.playoffs' }));

    await waitForBehaviorAssertion(fixture, () => {
      expect(reportCombobox).toHaveTextContent('reportType.playoffs');
      expect(screen.getByText('table.apiUnavailable')).toBeInTheDocument();
    });

    const seasonCombobox = screen.getByRole('combobox', { name: /season\.selector/ });
    fireEvent.click(seasonCombobox);
    fireEvent.click(await screen.findByRole('option', { name: '2023-2024' }));

    await waitForBehaviorAssertion(fixture, () => {
      expect(seasonCombobox).toHaveTextContent('2023-2024');
      expect(screen.getByRole('columnheader', { name: /tableColumnShort\.gaa/ })).toBeInTheDocument();
      expect(screen.getByText(goalieName)).toBeInTheDocument();
      expect(screen.queryByText('table.apiUnavailable')).not.toBeInTheDocument();
    });
    getGoalieData.mockClear();
    const statsModeToggle = screen.getByRole('switch', { name: 'statsModeToggle' });
    fireEvent.click(statsModeToggle);

    await waitForBehaviorAssertion(fixture, () => {
      expect(statsModeToggle).toHaveAttribute('aria-checked', 'true');
      expect(screen.queryByText('tableColumnShort.score')).not.toBeInTheDocument();
      expect(screen.getByText('tableColumnShort.scoreAdjustedByGames')).toBeInTheDocument();
      expect(getGoalieData).toHaveBeenCalledExactlyOnceWith({ reportType: 'playoffs', season: 2023 });
    });

    await closeDashboardSettingsDrawer(fixture);

    const searchInput = screen.getByLabelText('table.playerSearch');
    searchInput.focus();
    fireEvent.input(searchInput, { target: { value: goalieName } });

    await vi.waitFor(() => {
      const rows = screen.getAllByRole('row');
      expect(rows).toHaveLength(2);
    });

    const goalieRow = screen.getByText(goalieName).closest('tr');
    expect(goalieRow).not.toBeNull();

    fireEvent.click(goalieRow as HTMLElement);

    const dialog = await screen.findByRole('dialog', {}, { timeout: 15_000 });
    expect(
      within(dialog).queryByRole('switch', { name: /playerCardPositionFilter\./ })
    ).not.toBeInTheDocument();
    expect(within(dialog).getByRole('tab', { name: 'playerCard.bySeason' })).toBeInTheDocument();
    expect(within(dialog).getByRole('tab', { name: 'playerCard.graphs' })).toBeInTheDocument();

    const graphsTab = within(dialog).getByRole('tab', { name: 'playerCard.graphs' });
    fireEvent.click(graphsTab);

    await vi.waitFor(() => {
      expect(graphsTab).toHaveAttribute('aria-selected', 'true');
    });
  });
});
