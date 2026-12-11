import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen, within } from '@testing-library/angular';
import { TranslateTestingModule } from '@testing/translate-testing';

import { AppComponent } from '../../../app.component';
import {
  getBehaviorTestConfig,
  openDashboardSettingsDrawer,
  polyfillJsdom,
  provideDisabledMaterialAnimations,
  seedLocalStorage,
  slicedPlayers,
} from '../../../testing/behavior-test-utils';
import type { Player } from '@services/api.service';
import { FilterService } from '@services/filter.service';
import { MinGamesSliderComponent } from './min-games-slider.component';

@Component({
  imports: [MinGamesSliderComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<app-min-games-slider context="player" [maxGames]="maxGames" />`,
})
class MinGamesSliderHostComponent {
  maxGames = 10;
}

@Component({
  imports: [MinGamesSliderComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<app-min-games-slider context="goalie" [maxGames]="maxGames" />`,
})
class GoalieMinGamesSliderHostComponent {
  maxGames = 10;
}

describe('MinGamesSliderComponent — player stats user flow', { timeout: 60_000 }, () => {
  const highGamesPlayer = {
    ...slicedPlayers[0],
    id: 'high-games-player',
    name: 'High Games Player',
    games: 10,
    position: 'F',
    score: 123.4,
    scoreAdjustedByGames: 12.34,
    scoreByPosition: undefined,
    scoreByPositionAdjustedByGames: undefined,
  } as unknown as Player;
  const lowGamesPlayer = {
    ...slicedPlayers[1],
    id: 'low-games-player',
    name: 'Low Games Player',
    games: 6,
    position: 'F',
  } as unknown as Player;

  beforeEach(() => {
    polyfillJsdom();
    seedLocalStorage();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('keeps the position score fallback and slider maximum when the minimum games threshold increases', async () => {
    const { fixture } = await render(
      AppComponent,
      getBehaviorTestConfig({
        isMobile: false,
        players: [highGamesPlayer, lowGamesPlayer],
      })
    );

    const playerTable = await screen.findByRole('table');
    await screen.findByText(highGamesPlayer.name, {}, { timeout: 5000 });
    expect(within(playerTable).getByText(lowGamesPlayer.name)).toBeInTheDocument();

    await openDashboardSettingsDrawer();
    fireEvent.click(screen.getByRole('radio', { name: 'positionFilter.forwards' }));

    const minGamesSlider = await screen.findByRole('slider', {
      name: 'minGamesSlider.ariaLabel',
    });

    fireEvent.input(minGamesSlider, { target: { value: '7' } });
    fireEvent.change(minGamesSlider, { target: { value: '7' } });

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(minGamesSlider).toHaveValue('7');
      expect(minGamesSlider).toHaveAttribute('max', '10');
      expect(within(playerTable).getByText(highGamesPlayer.name)).toBeInTheDocument();
      expect(within(playerTable).queryByText(lowGamesPlayer.name)).not.toBeInTheDocument();
      expect(within(playerTable).getByRole('cell', { name: '123.4' })).toBeInTheDocument();
      expect(within(playerTable).getByRole('cell', { name: '12.34' })).toBeInTheDocument();
    });
  });

  it('clamps an impossible minimum games filter to the current maximum', async () => {
    const { fixture } = await render(MinGamesSliderHostComponent, {
      imports: [TranslateTestingModule],
      providers: [provideDisabledMaterialAnimations()],
    });
    const filterService = TestBed.inject(FilterService);

    filterService.updatePlayerFilters({ minGames: 12 });
    fixture.detectChanges();

    const minGamesSlider = await screen.findByRole('slider', {
      name: 'minGamesSlider.ariaLabel',
    });

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(minGamesSlider).toHaveValue('10');
      expect(filterService.playerFiltersSignal().minGames).toBe(10);
    });
  });

  it('updates goalie filters without touching player filters when used in goalie context', async () => {
    await render(GoalieMinGamesSliderHostComponent, {
      imports: [TranslateTestingModule],
      providers: [provideDisabledMaterialAnimations()],
    });
    const filterService = TestBed.inject(FilterService);

    const minGamesSlider = await screen.findByRole('slider', {
      name: 'minGamesSlider.ariaLabel',
    });

    fireEvent.input(minGamesSlider, { target: { value: '7' } });
    fireEvent.change(minGamesSlider, { target: { value: '7' } });

    await vi.waitFor(() => {
      expect(minGamesSlider).toHaveValue('7');
      expect(filterService.goalieFiltersSignal().minGames).toBe(7);
      expect(filterService.playerFiltersSignal().minGames).toBe(0);
    });
  });
});
