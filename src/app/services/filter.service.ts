import { Injectable, WritableSignal, computed, inject, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { ReportType } from './api.service';
import { SettingsService } from './settings.service';

export type PositionFilter = 'all' | 'F' | 'D';

export interface FilterState {
  reportType: ReportType;
  season?: number;
  statsPerGame: boolean;
  minGames: number;
  positionFilter: PositionFilter;
}

type ContextFilters = Pick<FilterState, 'statsPerGame' | 'minGames' | 'positionFilter'>;
const DEFAULT_CONTEXT_FILTERS: ContextFilters = {
  statsPerGame: false,
  minGames: 0,
  positionFilter: 'all',
};

@Injectable({
  providedIn: 'root',
})
export class FilterService {
  private readonly settingsService = inject(SettingsService);

  private readonly playerFiltersState = signal(DEFAULT_CONTEXT_FILTERS);
  private readonly goalieFiltersState = signal(DEFAULT_CONTEXT_FILTERS);

  readonly playerFiltersSignal = computed(() => ({
    ...this.settingsService.statsFiltersSignal(),
    ...this.playerFiltersState(),
  }));
  readonly goalieFiltersSignal = computed(() => ({
    ...this.settingsService.statsFiltersSignal(),
    ...this.goalieFiltersState(),
  }));
  readonly playerFilters$ = toObservable(this.playerFiltersSignal);
  readonly goalieFilters$ = toObservable(this.goalieFiltersSignal);

  updatePlayerFilters(change: Partial<FilterState>): void {
    this.updateFilters(this.playerFiltersState, change);
  }

  updateGoalieFilters(change: Partial<FilterState>): void {
    this.updateFilters(this.goalieFiltersState, change);
  }

  private updateFilters(
    state: WritableSignal<ContextFilters>,
    change: Partial<FilterState>
  ): void {
    const { season, reportType, ...contextChange } = change;
    if (Object.hasOwn(change, 'season')) this.settingsService.setSeason(season ?? null);
    if (reportType !== undefined) this.settingsService.setReportType(reportType);
    if (Object.keys(contextChange).length) {
      state.update((current) => ({ ...current, ...contextChange }));
    }
  }

  resetPlayerFilters(): void {
    this.playerFiltersState.set(DEFAULT_CONTEXT_FILTERS);
  }

  resetGoalieFilters(): void {
    this.goalieFiltersState.update((current) => ({
      ...current,
      statsPerGame: false,
      minGames: 0,
    }));
  }

  resetAll(): void {
    this.updatePlayerFilters({ reportType: 'regular', season: undefined });
    this.resetPlayerFilters();
    this.resetGoalieFilters();
  }
}
