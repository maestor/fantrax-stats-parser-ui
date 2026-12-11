import { TestBed } from '@angular/core/testing';
import type { Player } from './api.service';
import { ComparisonService } from './comparison.service';
import { FilterService } from './filter.service';
import { SettingsService } from './settings.service';
import { TeamService } from './team.service';
import { slicedPlayers } from '../testing/behavior-test-utils';

describe('Dashboard filters and comparison', () => {
  afterEach(() => localStorage.clear());

  it('shares persisted filters across contexts and clears selection once per shared filter change', () => {
    localStorage.setItem('fantrax.settings', JSON.stringify({
      selectedTeamId: '1', startFromSeason: 2012, season: 2019, reportType: 'playoffs',
    }));
    const settings = TestBed.inject(SettingsService);
    const filters = TestBed.inject(FilterService);
    const comparison = TestBed.inject(ComparisonService);
    const team = TestBed.inject(TeamService);
    const clear = vi.spyOn(comparison, 'clear');
    const player = slicedPlayers[0] as unknown as Player;
    TestBed.tick();
    expect(filters.playerFiltersSignal()).toMatchObject({ season: 2019, reportType: 'playoffs' });
    expect(filters.goalieFiltersSignal()).toMatchObject({ season: 2019, reportType: 'playoffs' });

    comparison.toggle(player);
    filters.updatePlayerFilters({ minGames: 10, positionFilter: 'D' });
    settings.setDisableSelectedTeamHighlight(true);
    TestBed.tick();
    expect(comparison.selectionSignal()).toEqual([player]);
    expect(clear).not.toHaveBeenCalled();

    filters.updateGoalieFilters({ reportType: 'playoffs', season: 2023, statsPerGame: true });
    expect(filters.playerFiltersSignal()).toEqual({
      reportType: 'playoffs', season: 2023, minGames: 10, positionFilter: 'D', statsPerGame: false,
    });
    expect(comparison.selectionSignal()).toEqual([player]);
    TestBed.tick();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(comparison.selectionSignal()).toEqual([]);

    comparison.toggle(player);
    filters.updatePlayerFilters({ reportType: 'both', season: undefined });
    expect(filters.goalieFiltersSignal()).toEqual({
      reportType: 'both', season: undefined, minGames: 0, positionFilter: 'all', statsPerGame: true,
    });
    TestBed.tick();
    expect(clear).toHaveBeenCalledTimes(2);
    expect(comparison.selectionSignal()).toEqual([]);
    expect(JSON.parse(localStorage.getItem('fantrax.settings')!)).toEqual({
      selectedTeamId: '1', startFromSeason: 2012, season: null, reportType: 'both',
      disableSelectedTeamHighlight: true,
    });

    comparison.toggle(player);
    settings.setStartFromSeason(2015);
    TestBed.tick();
    expect(comparison.selectionSignal()).toEqual([]);

    comparison.toggle(player);
    team.setTeamId('29');
    filters.resetAll();
    TestBed.tick();
    expect(comparison.selectionSignal()).toEqual([]);
    for (const contextFilters of [filters.playerFiltersSignal(), filters.goalieFiltersSignal()]) {
      expect(contextFilters).toEqual({
        reportType: 'regular', season: undefined, minGames: 0, positionFilter: 'all', statsPerGame: false,
      });
    }
  });
});
