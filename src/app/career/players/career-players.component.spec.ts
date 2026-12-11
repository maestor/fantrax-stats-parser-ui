import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/angular';
import { Subject } from 'rxjs';
import { TranslateTestingModule } from '@testing/translate-testing';
import { CareerListComponent } from '../list/career-list.component';
import { ApiService, CareerPlayerListItem } from '@services/api.service';
import { FooterVisibilityService } from '@services/footer-visibility.service';
import { careerPlayersFixture, polyfillJsdom, provideDisabledMaterialAnimations } from '../../testing/behavior-test-utils';

describe('CareerListComponent (players)', () => {
  beforeEach(() => polyfillJsdom());

  async function setup() {
    const response = new Subject<CareerPlayerListItem[]>();
    const view = await render(CareerListComponent, {
      imports: [TranslateTestingModule],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { data: { careerListKind: 'players' } } } },
        provideDisabledMaterialAnimations(),
        { provide: ApiService, useValue: { getCareerPlayers: () => response } },
      ],
    });
    return { ...view, response, footer: TestBed.inject(FooterVisibilityService) };
  }

  it('shows loading, then formatted career rows that can be searched', async () => {
    const { response, footer } = await setup();
    expect(screen.getByText('table.loading')).toBeInTheDocument();
    expect(footer.footerVisible()).toBe(false);
    const row = careerPlayersFixture.find((player) => player.name === 'Jamie Benn')!;
    response.next([row]);
    response.complete();
    const cell = await screen.findByRole('cell', { name: `${row.position} ${row.name}` });
    expect(within(cell.closest('[role="row"]') as HTMLElement).getAllByRole('cell', { name: '2012-13' }).length).toBeGreaterThan(0);
    expect(screen.queryByText('table.loading')).not.toBeInTheDocument();
    expect(footer.footerVisible()).toBe(true);
    fireEvent.input(screen.getByRole('searchbox', { name: 'table.careerPlayerSearch' }), { target: { value: 'no matching career' } });
    expect(await screen.findByText('table.noSearchResults')).toBeInTheDocument();
  });

  it('renders a linked history-only identity with zero counts and missing season dashes', async () => {
    const { response } = await setup();
    response.next([{
      id: 'prospect', name: 'Prospect', position: 'D',
      firstSeason: null, lastSeason: null, seasonsOwned: 0, seasonsPlayedRegular: 0,
      seasonsPlayedPlayoffs: 0, teamsOwned: 0, teamsPlayedRegular: 0,
      teamsPlayedPlayoffs: 0, regularGames: 0, playoffGames: 0,
    }]);
    response.complete();
    const link = await screen.findByRole('link', { name: /Prospect/ });
    expect(link).toHaveAttribute('href', '/career/players/prospect-prospect');
    const row = within(link.closest('[role="row"]') as HTMLElement);
    expect(row.getAllByRole('cell', { name: '-' })).toHaveLength(2);
    expect(row.getAllByRole('cell', { name: '0' })).toHaveLength(8);
  });

  it('sorts by the skater name while displaying the position prefix', async () => {
    const { response } = await setup();
    const player = careerPlayersFixture[0];
    response.next([
      { ...player, id: 'zulu', name: 'Zulu Skater', position: 'D' },
      { ...player, id: 'alpha', name: 'Alpha Skater', position: 'F' },
    ]);

    await screen.findByRole('link', { name: 'F Alpha Skater' });
    expect(screen.getAllByRole('link').map((link) => link.textContent?.trim())).toEqual([
      'F Alpha Skater',
      'D Zulu Skater',
    ]);
  });

  it('finishes loading with the empty state for an empty response', async () => {
    const { response, footer } = await setup();
    response.next([]);
    response.complete();
    expect(await screen.findByText('table.noSearchResults')).toBeInTheDocument();
    expect(footer.footerVisible()).toBe(true);
  });

  it('shows the API error and releases the footer when loading fails', async () => {
    const { response, footer } = await setup();
    response.error(new Error('career request failed'));
    expect(await screen.findByText('table.apiUnavailable')).toBeInTheDocument();
    expect(screen.queryByText('table.loading')).not.toBeInTheDocument();
    expect(footer.footerVisible()).toBe(true);
  });

  it('ignores a late result after leaving the career page', async () => {
    const { response, fixture, footer } = await setup();
    fixture.destroy();
    footer.beginNavigation();
    response.next(careerPlayersFixture);
    response.complete();
    await waitFor(() => expect(footer.footerVisible()).toBe(false));
  });
});
