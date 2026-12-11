import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Observable, auditTime, catchError, combineLatest, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { ApiParams, ApiService, Goalie, Player } from '@services/api.service';
import { ComparisonService } from '@services/comparison.service';
import { DrawerContextService } from '@services/drawer-context.service';
import { FilterService, FilterState } from '@services/filter.service';
import { FooterVisibilityService } from '@services/footer-visibility.service';
import { SettingsService } from '@services/settings.service';
import { StatsService } from '@services/stats.service';
import { TeamService } from '@services/team.service';
import { Column } from '@shared/column.types';
import { StatsTableComponent, TableRow } from '@shared/stats-table/stats-table.component';
import { GOALIE_COLUMNS, GOALIE_SEASON_COLUMNS, PLAYER_COLUMNS } from '@shared/table-columns';
import { StatsContext } from '@shared/types/context.types';
import { toApiTeamId } from '@shared/utils/api.utils';

type TableView = {
  columns: Column[];
  sortColumn: 'score' | 'scoreAdjustedByGames';
  rows: (Player | Goalie)[];
  loading: boolean;
  apiError: boolean;
};

@Component({
  selector: 'app-dashboard-stats',
  imports: [StatsTableComponent],
  templateUrl: './dashboard-stats.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardStatsComponent implements OnInit {
  readonly context = input<StatsContext>(inject(ActivatedRoute).snapshot.data['statsContext'] ?? 'player');

  private readonly apiService = inject(ApiService);
  private readonly filterService = inject(FilterService);
  private readonly statsService = inject(StatsService);
  private readonly teamService = inject(TeamService);
  private readonly settingsService = inject(SettingsService);
  private readonly drawerContextService = inject(DrawerContextService);
  private readonly footerVisibilityService = inject(FooterVisibilityService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly comparisonService = inject(ComparisonService);

  protected readonly canSelectRow$ = this.comparisonService.canSelectMore$;
  protected readonly isRowSelected = (row: TableRow) => this.comparisonService.isSelected(row as Player | Goalie);
  protected readonly onRowSelect = (row: TableRow) => this.comparisonService.toggle(row as Player | Goalie);

  protected readonly view = signal<TableView>({
    columns: [],
    sortColumn: 'score',
    rows: [],
    loading: true,
    apiError: false,
  });

  ngOnInit(): void {
    const context = this.context();
    const isGoalie = context === 'goalie';
    const footerCycle = this.footerVisibilityService.currentCycle();
    let footerReady = false;

    combineLatest([
      isGoalie ? this.filterService.goalieFilters$ : this.filterService.playerFilters$,
      this.teamService.selectedTeamId$,
      this.settingsService.startFromSeason$,
    ]).pipe(
      // Settle synchronous team, season, and filter resets before deciding whether to fetch.
      auditTime(0),
      map(([filters, selectedTeamId, startFromSeason]) => {
        const { reportType, season } = filters;
        const teamId = toApiTeamId(selectedTeamId);
        const startFrom = season === undefined ? startFromSeason : undefined;
        const params: ApiParams = {
          reportType,
          season,
          ...(teamId === undefined ? {} : { teamId }),
          ...(startFrom === undefined ? {} : { startFrom }),
        };
        return { filters, params };
      }),
      distinctUntilChanged((a, b) =>
        a.params.teamId === b.params.teamId &&
        a.params.startFrom === b.params.startFrom &&
        a.filters.reportType === b.filters.reportType &&
        a.filters.season === b.filters.season &&
        a.filters.statsPerGame === b.filters.statsPerGame &&
        a.filters.minGames === b.filters.minGames &&
        (isGoalie || a.filters.positionFilter === b.filters.positionFilter)
      ),
      switchMap(({ filters, params }) => {
        const baseColumns = isGoalie
          ? (filters.season ? GOALIE_SEASON_COLUMNS : GOALIE_COLUMNS)
          : PLAYER_COLUMNS;
        const presentation = {
          columns: filters.statsPerGame ? baseColumns.filter(({ field }) => field !== 'score') : baseColumns,
          sortColumn: filters.statsPerGame ? 'scoreAdjustedByGames' as const : 'score' as const,
        };

        // Wait for the new team's oldest season before requesting all-season data.
        if (params.season === undefined && params.startFrom === undefined) {
          return of({ ...presentation, status: 'waiting' as const, rows: [], maxGames: 0 });
        }

        return this.loadRows(context, params, filters).pipe(
          map((rows) => ({
            ...presentation,
            status: 'ready' as const,
            maxGames: Math.max(0, ...rows.map(({ games }) => games)),
            rows: rows.filter(({ games }) => games >= filters.minGames),
          })),
          catchError(() => of({ ...presentation, status: 'error' as const, rows: [] })),
          startWith({ ...presentation, status: 'loading' as const }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((result) => {
      const { columns, sortColumn, status } = result;
      this.view.set({
        columns,
        sortColumn,
        rows: status === 'loading' ? this.view().rows : result.rows,
        loading: status === 'loading' || status === 'waiting',
        apiError: status === 'error',
      });
      if (status === 'ready' || status === 'waiting') {
        this.drawerContextService.setMaxGames(context, result.maxGames);
      }
      if (!footerReady && (status === 'ready' || status === 'error')) {
        footerReady = true;
        this.footerVisibilityService.markReady(footerCycle);
      }
    });
  }

  private loadRows(
    context: StatsContext, params: ApiParams, filters: FilterState,
  ): Observable<(Player | Goalie)[]> {
    if (context === 'goalie') {
      return this.apiService.getGoalieData(params).pipe(
        map((rows) => filters.statsPerGame ? this.statsService.getGoalieStatsPerGame(rows) : rows),
      );
    }

    return this.apiService.getPlayerData(params).pipe(
      map((rows) => {
        const players = filters.statsPerGame ? this.statsService.getPlayerStatsPerGame(rows) : rows;
        if (filters.positionFilter === 'all') return players;

        return players.filter(({ position }) => position === filters.positionFilter).map((player) => ({
          ...player,
          _originalScore: player.score,
          _originalScoreAdjustedByGames: player.scoreAdjustedByGames,
          score: (filters.statsPerGame ? player.scoreByPositionAdjustedByGames : player.scoreByPosition) ?? player.score,
          scoreAdjustedByGames: player.scoreByPositionAdjustedByGames ?? player.scoreAdjustedByGames,
        }));
      }),
    );
  }
}
