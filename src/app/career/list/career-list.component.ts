import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Observable, catchError, map, of, tap } from 'rxjs';

import { ApiService, CareerGoalieListItem, CareerPlayerListItem } from '@services/api.service';
import { FooterVisibilityService } from '@services/footer-visibility.service';
import { TableRow } from '@shared/stats-table/stats-table.component';
import { VirtualTableComponent } from '@shared/stats-table/virtual-table.component';
import type { VirtualTableBrowseState } from '@shared/stats-table/virtual-table.component';
import { CAREER_GOALIE_COLUMNS, CAREER_PLAYER_COLUMNS } from '@shared/table-columns';
import { careerProfileSlug } from '@shared/utils/career-profile-url.utils';
import { formatSeasonDisplay } from '@shared/utils/season.utils';

import { CareerListKind, CareerListStateService } from '../career-list-state.service';

type CareerListItem = CareerPlayerListItem | CareerGoalieListItem;

@Component({
  selector: 'app-career-list',
  imports: [VirtualTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './career-list.component.html',
})
export class CareerListComponent {
  private readonly kind = inject(ActivatedRoute).snapshot.data['careerListKind'] as CareerListKind;
  private readonly listState = inject(CareerListStateService);
  private readonly apiService = inject(ApiService);
  private readonly footerVisibilityService = inject(FooterVisibilityService);
  private readonly footerVisibilityCycle = this.footerVisibilityService.currentCycle();

  readonly browseState = this.listState.restore(this.kind);
  readonly columns = this.kind === 'players' ? CAREER_PLAYER_COLUMNS : CAREER_GOALIE_COLUMNS;
  readonly searchLabelKey = this.kind === 'players' ? 'table.careerPlayerSearch' : 'table.playerSearch';

  readonly rowLink = (row: TableRow): string[] => {
    const { name, id } = row as CareerListItem;
    return [`/career/${this.kind}`, careerProfileSlug(name, id)];
  };

  readonly formatCell = (
    row: TableRow,
    column: string,
    value: number | string | undefined,
  ): string => {
    if (this.kind === 'players' && column === 'name') {
      return `${(row as CareerPlayerListItem).position} ${String(value ?? '-')}`;
    }

    if ((column === 'firstSeason' || column === 'lastSeason') && typeof value === 'number') {
      return formatSeasonDisplay(value);
    }

    return value === undefined ? '-' : String(value);
  };

  private readonly request: Observable<CareerListItem[]> = this.kind === 'players'
    ? this.apiService.getCareerPlayers()
    : this.apiService.getCareerGoalies();

  readonly requestState = toSignal(
    this.request.pipe(
      map((data) => ({ data, loading: false, apiError: false })),
      catchError(() => of({ data: [], loading: false, apiError: true })),
      tap(() => this.footerVisibilityService.markReady(this.footerVisibilityCycle)),
    ),
    { initialValue: { data: [], loading: true, apiError: false } },
  );

  saveBrowseState(state: VirtualTableBrowseState): void {
    this.listState.save(this.kind, state);
  }
}
