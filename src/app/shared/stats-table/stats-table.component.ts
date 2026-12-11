import { RouterLink } from '@angular/router';
import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  computed,
  PLATFORM_ID,
  inject,
  input,
  ViewChild,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ChangeDetectionStrategy
} from '@angular/core';
import { AsyncPipe, NgClass, isPlatformBrowser } from '@angular/common';
import { Observable, of } from 'rxjs';

import { TranslateService } from '@ngx-translate/core';
import { TRANSLATE_IMPORTS } from '@shared/translate/translate-imports';
import { MatTable, MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { SortDirection } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { Column, ColumnIcon } from '@shared/column.types';
import { formatStatDisplayValue } from '@shared/utils/stat-value-format.utils';
import {
  Player,
  Goalie,
  RegularLeaderboardEntry,
  PlayoffLeaderboardEntry,
  TransactionLeaderboardEntry,
  CareerPlayerListItem,
  CareerGoalieListItem,
} from '@services/api.service';
import { ExpandedRowViewModel } from '@shared/table-row-expansion.types';
import {
  StatsTablePlayerCardService,
} from './stats-table-player-card.service';

const ROW_NUMBER_COLUMN = '__rowNumber';

export type TableRow =
  | Player
  | Goalie
  | RegularLeaderboardEntry
  | PlayoffLeaderboardEntry
  | TransactionLeaderboardEntry
  | CareerPlayerListItem
  | CareerGoalieListItem
  | ({ playerPosition: string } & CareerPlayerListItem);

@Component({
  selector: 'app-stats-table',
  imports: [
    RouterLink,
    AsyncPipe,
    NgClass,
    ...TRANSLATE_IMPORTS,
    MatTableModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSortModule,
    MatTooltipModule,
    MatCheckboxModule,
    MatIconModule,
  ],
  templateUrl: './stats-table.component.html',
  styleUrl: './stats-table.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [StatsTablePlayerCardService],
})
export class StatsTableComponent implements AfterViewInit, OnChanges, OnDestroy {
  private cdr = inject(ChangeDetectorRef);
  private readonly platformId = inject(PLATFORM_ID);
  private translate = inject(TranslateService);
  private readonly playerCardService = inject(StatsTablePlayerCardService);

  readonly data = input.required<TableRow[]>();
  readonly columns = input.required<Column[]>();
  readonly defaultSortColumn = input('score');
  readonly loading = input(false);
  readonly apiError = input(false);
  readonly tableId = input('stats-table');
  readonly showSearch = input(true);
  readonly searchLabelKey = input('table.playerSearch');
  readonly showPositionColumn = input(true);
  readonly positionValue = input<
    ((row: TableRow, index: number) => string | number) | undefined
  >(undefined);
  readonly selectRow = input(false);
  readonly isRowSelected = input<((row: TableRow) => boolean) | undefined>(undefined);
  readonly canSelectRow$ = input<Observable<boolean>>(of(true));
  readonly onRowSelect = input<((row: TableRow) => void) | undefined>(undefined);
  readonly clickable = input(true);
  readonly formatCell = input<
    ((column: string, value: number | string | undefined) => string) | undefined
  >(undefined);
  readonly expandable = input(false);
  readonly rowKey = input<((row: TableRow, index: number) => string) | undefined>(undefined);
  readonly isRowExpandable = input<((row: TableRow) => boolean) | undefined>(undefined);
  readonly expandedRowsFor = input<((row: TableRow) => ExpandedRowViewModel[]) | undefined>(undefined);
  readonly expandToggleAriaLabel = input<
    ((row: TableRow, expanded: boolean) => string) | undefined
  >(undefined);
  readonly expandedHeaderLabels = input<
    { season: string; primary: string; secondary?: string; primaryAlign?: 'left' | 'center' } | undefined
  >(undefined);

  private loadingIntervalId?: ReturnType<typeof setInterval>;
  private loadingStartMs?: number;
  loadingProgress = 0;
  loadingBuffer = 0;

  readonly instructionsId = computed(() => `${this.tableId()}-instructions`);
  readonly instructionsKey = computed(() => {
    if (this.clickable()) return 'a11y.tableNavigationHint';
    if (this.expandable()) return 'a11y.tableNavigationHintExpandable';
    return 'a11y.tableNavigationHintReadOnly';
  });
  readonly displayedFields = computed(() => {
    const fields = this.columns().map((column) => column.field);
    return this.showPositionColumn() ? [ROW_NUMBER_COLUMN, ...fields] : fields;
  });

  activeRowIndex = 0;
  readonly expandedDetailColumns = ['expandedDetail'];

  readonly dataSource = new MatTableDataSource<TableRow>([]);
  private rowKeyMap = new WeakMap<object, string>();
  private expandedRowKeys = new Set<string>();

  @ViewChild(MatTable, { read: MatTable }) table?: MatTable<TableRow>;
  @ViewChild(MatSort) sort!: MatSort;
  @ViewChild('searchInput', { read: ElementRef }) searchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('tableRoot', { read: ElementRef }) tableRootRef?: ElementRef<HTMLElement>;

  ngOnChanges(changes: SimpleChanges<StatsTableComponent>): void {
    if (changes.data) {
      this.rebuildRowKeyMap();
      this.expandedRowKeys.clear();
      this.dataSource.data = this.data();

      // Reset focus to first row when the dataset changes.
      this.activeRowIndex = 0;
      setTimeout(() => this.ensureActiveRowInRange(), 0);
    }

    if (changes.columns || changes.defaultSortColumn) {
      this.applyDefaultSort();
    }

    if (changes.data || changes.columns || changes.showPositionColumn) {
      this.refreshTableStructure();
    }

    if (changes.loading) {
      this.onLoadingChanged(this.loading());
    }
  }

  ngOnDestroy(): void {
    this.clearLoadingProgressTimer();
  }

  private onLoadingChanged(isLoading: boolean) {
    this.clearLoadingProgressTimer();

    if (!isLoading || !isPlatformBrowser(this.platformId)) {
      this.loadingProgress = 0;
      this.loadingBuffer = 0;
      return;
    }

    this.loadingStartMs = Date.now();
    this.updateLoadingProgress();
    this.loadingIntervalId = setInterval(() => {
      this.updateLoadingProgress();
      this.cdr.markForCheck();
    }, 200);
  }

  private updateLoadingProgress() {
    const elapsedMs = Math.max(0, Date.now() - (this.loadingStartMs ?? Date.now()));
    const expectedMs = 60_000;
    const progress = Math.min(100, Math.round((elapsedMs / expectedMs) * 100));
    const buffer = Math.min(100, progress + 15);

    this.loadingProgress = progress;
    this.loadingBuffer = buffer;
  }

  private clearLoadingProgressTimer() {
    if (this.loadingIntervalId) {
      clearInterval(this.loadingIntervalId);
      this.loadingIntervalId = undefined;
    }

    this.loadingStartMs = undefined;
  }

  ngAfterViewInit(): void {
    if (this.sort) {
      this.dataSource.sort = this.sort;
      this.applyDefaultSort();
    }

    this.refreshTableStructure();
    this.cdr.detectChanges();
    this.ensureActiveRowInRange();
  }

  private refreshTableStructure(): void {
    if (!this.table) {
      return;
    }

    queueMicrotask(() => {
      this.table?.renderRows();
      this.table?.updateStickyColumnStyles();
      this.table?.updateStickyHeaderRowStyles();
      this.table?.updateStickyFooterRowStyles();
      this.cdr.markForCheck();
    });
  }

  private applyDefaultSort(): void {
    if (!this.sort) {
      return;
    }

    const desired = this.defaultSortColumn();
    if (!desired) {
      this.sort.active = '';
      this.sort.direction = '';
      return;
    }

    const columns = this.columns();
    const fallback = columns.find((column) => column.field !== ROW_NUMBER_COLUMN) ?? columns[0];
    this.sort.active = columns.some((column) => column.field === desired)
      ? desired
      : (fallback?.field ?? desired);
    this.sort.direction = 'desc';
    this.dataSource.data = this.dataSource.sortData(
      [...this.dataSource.data],
      this.sort,
    );
  }

  getHeaderIconType(column: Column): ColumnIcon['type'] | null {
    return column.icon?.type ?? null;
  }

  getInitialSortDirection(column: Column): SortDirection {
    return column.initialSortDirection ?? 'desc';
  }

  getCellClass(column: Column): { 'col-left': boolean; 'col-center': boolean } {
    return {
      'col-left': column.align === 'left',
      'col-center': column.align !== 'left',
    };
  }

  getCellDelta(column: Column, row: TableRow): { text: string; className?: string } | undefined {
    return column.cellDelta?.(row);
  }

  getPositionDisplay(row: TableRow, i: number): string | number {
    const positionValue = this.positionValue();
    return positionValue ? positionValue(row, i) : i + 1;
  }

  getCellValue(row: TableRow, field: string): number | string | undefined {
    return (row as Record<string, unknown>)[field] as number | string | undefined;
  }

  formatDefaultCellValue(column: string, value: number | string | undefined): string {
    return formatStatDisplayValue(column, value);
  }

  shouldShowExpandToggle(row: TableRow): boolean {
    return this.expandable() && this.isRowExpandable()!(row);
  }

  toggleRowExpansion(row: TableRow, event?: Event): void {
    event?.stopPropagation();
    if (!this.shouldShowExpandToggle(row)) return;

    const key = this.resolveRowKey(row);
    if (this.expandedRowKeys.has(key)) {
      this.expandedRowKeys.delete(key);
      this.refreshRenderedRows();
      return;
    }

    this.expandedRowKeys.add(key);
    this.refreshRenderedRows();
  }

  onMainRowClick(row: TableRow, event: MouseEvent): void {
    if (this.clickable()) {
      void this.selectItem(row);
      return;
    }

    if (this.expandable() && this.shouldShowExpandToggle(row)) {
      const wasExpanded = this.isExpanded(row);
      this.toggleRowExpansion(row);
      const isNowExpanded = this.isExpanded(row);
      if (wasExpanded && !isNowExpanded) {
        (event.currentTarget as HTMLElement | null)?.blur();
      }
    }
  }

  isRowInteractive(row: TableRow): boolean {
    return this.clickable() || (this.expandable() && this.shouldShowExpandToggle(row));
  }

  isExpanded(row: TableRow): boolean {
    if (!this.expandable()) return false;
    return this.expandedRowKeys.has(this.resolveRowKey(row));
  }

  isExpandedDetailRow = (_index: number, row: TableRow): boolean =>
    this.expandable() && this.isExpanded(row) && this.shouldShowExpandToggle(row);

  getExpandedRows(row: TableRow): ExpandedRowViewModel[] {
    if (!this.expandable() || !this.shouldShowExpandToggle(row) || !this.isExpanded(row)) return [];
    return this.expandedRowsFor()!(row);
  }

  getExpandToggleAriaLabel(row: TableRow): string {
    const expanded = this.isExpanded(row);
    const label = this.expandToggleAriaLabel();
    if (label) return label(row, expanded);

    const key = expanded ? 'a11y.collapseSeasonDetails' : 'a11y.expandSeasonDetails';
    return this.translate.instant(key, { name: this.getRowLabel(row) });
  }

  getDetailRowId(row: TableRow): string {
    return `expanded-detail-${this.resolveRowKey(row)}`;
  }

  filterItems(event: Event) {
    const filterValue = (event.target as HTMLInputElement).value;
    this.dataSource.filter = filterValue.trim().toLowerCase();
    setTimeout(() => this.ensureActiveRowInRange(), 0);
  }

  async selectItem(data: TableRow): Promise<void> {
    const allRows = this.dataSource.filteredData as (Player | Goalie)[];
    await this.playerCardService.openPlayerCard({
      row: data as Player | Goalie,
      allRows,
      onNavigate: (index) => this.syncPlayerCardRow(allRows[index], false),
      onClose: (index) => this.syncPlayerCardRow(allRows[index], true),
    });
  }

  onRowSelectToggle(row: TableRow): void {
    this.onRowSelect()?.(row);
  }

  onPlayerCardPrefetchIntent(): void {
    this.playerCardService.onPlayerCardPrefetchIntent(this.clickable());
  }

  onSearchKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown') {
      return;
    }

    if (this.getRowCount() === 0) {
      return;
    }

    event.preventDefault();
    this.focusRow(this.activeRowIndex);
  }

  onHeaderKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowDown': {
        if (this.getRowCount() === 0) {
          return;
        }

        event.preventDefault();
        this.focusRow(0);
        return;
      }
      case 'ArrowUp': {
        if (!this.showSearch()) return;
        const input = this.searchInput?.nativeElement;
        if (!input) {
          return;
        }

        event.preventDefault();
        input.focus();
        return;
      }
      default:
        return;
    }
  }

  onRowFocus(index: number): void {
    this.activeRowIndex = index;
  }

  getRowTabIndex(index: number): number {
    return index === this.activeRowIndex ? 0 : -1;
  }

  getRenderedRowKey(row: TableRow, index: number): string {
    return this.resolveRowKey(row, index);
  }

  getRowNavigationIndex(row: TableRow, index: number): number {
    const dataIndex = this.dataSource.data.indexOf(row);
    return dataIndex >= 0 ? dataIndex : index;
  }

  onRowKeydown(event: KeyboardEvent, row: TableRow, index: number): void {
    switch (event.key) {
      case ' ': {
        if (this.clickable()) return;
        if (!this.expandable() || !this.shouldShowExpandToggle(row)) return;
        event.preventDefault();
        this.toggleRowExpansion(row, event);
        return;
      }
      case 'Enter': {
        if (this.clickable()) {
          event.preventDefault();
          void this.selectItem(row);
          return;
        }

        if (!this.expandable() || !this.shouldShowExpandToggle(row)) return;
        event.preventDefault();
        this.toggleRowExpansion(row, event);
        return;
      }
      case 'PageDown': {
        event.preventDefault();
        this.focusRow(index + 10);
        return;
      }
      case 'PageUp': {
        event.preventDefault();
        this.focusRow(index - 10);
        return;
      }
      case 'ArrowDown': {
        event.preventDefault();
        this.focusRow(index + 1);
        return;
      }
      case 'ArrowUp': {
        event.preventDefault();
        this.focusRow(index - 1);
        return;
      }
      case 'Home': {
        event.preventDefault();
        this.focusRow(0);
        return;
      }
      case 'End': {
        event.preventDefault();
        this.focusRow(this.getRowCount() - 1);
        return;
      }
      default:
        return;
    }
  }

  getRowAriaLabel(row: TableRow, translateKey: string): string {
    const name = this.getRowLabel(row);
    return this.translate.instant(translateKey, { name });
  }

  focusRowByKey(rowKey: string): boolean {
    const dataRowIndex = this.dataSource.data.findIndex(
      (row, index) => this.resolveRowKey(row, index) === rowKey,
    );
    if (dataRowIndex < 0) {
      return false;
    }

    this.activeRowIndex = dataRowIndex;
    this.cdr.detectChanges();

    const renderedRowIndex = this.findRenderedRowIndexByKey(rowKey);
    this.focusRow(renderedRowIndex >= 0 ? renderedRowIndex : this.activeRowIndex);
    return true;
  }

  private getRowLabel(row: TableRow): string {
    const rowWithLabel = row as { name?: string; teamName?: string };
    return rowWithLabel.name ?? rowWithLabel.teamName ?? '';
  }

  private findRenderedRowIndexByKey(rowKey: string): number {
    const rows = Array.from(
      this.tableRootRef?.nativeElement.querySelectorAll<HTMLElement>('[data-row-index]') ?? [],
    );

    return rows.findIndex((row) => row.dataset['rowKey'] === rowKey);
  }

  private rebuildRowKeyMap(): void {
    this.rowKeyMap = new WeakMap<object, string>();
    this.data().forEach((row, index) => {
      this.rowKeyMap.set(row, this.resolveRowKey(row, index));
    });
  }

  private resolveRowKey(row: TableRow, index?: number): string {
    const rowKey = this.rowKey();
    if (rowKey) {
      const resolvedIndex = index ?? this.dataSource.data.indexOf(row);
      return rowKey(row, resolvedIndex >= 0 ? resolvedIndex : 0);
    }

    const mapped = this.rowKeyMap.get(row);
    if (mapped) return mapped;
    const fallbackIndex = index ?? this.dataSource.data.indexOf(row);
    return String(fallbackIndex >= 0 ? fallbackIndex : 0);
  }

  private refreshRenderedRows(): void {
    this.dataSource.data = [...this.dataSource.data];
    this.cdr.detectChanges();
  }

  private getRowCount(): number {
    return this.tableRootRef?.nativeElement.querySelectorAll('[data-row-index]').length ?? 0;
  }

  private ensureActiveRowInRange(): void {
    const rowCount = this.getRowCount();
    if (rowCount === 0) {
      this.activeRowIndex = 0;
      return;
    }

    if (this.activeRowIndex < 0) {
      this.activeRowIndex = 0;
    }
    if (this.activeRowIndex > rowCount - 1) {
      this.activeRowIndex = rowCount - 1;
    }
    this.cdr.markForCheck();
  }

  private focusRow(index: number): void {
    const tableEl = this.tableRootRef?.nativeElement;
    if (!tableEl) return;

    const rows = Array.from(tableEl.querySelectorAll<HTMLElement>('[data-row-index]'));
    if (rows.length === 0) return;

    const clampedIndex = Math.max(0, Math.min(index, rows.length - 1));
    this.activeRowIndex = clampedIndex;
    this.cdr.detectChanges();

    const refreshedRows = Array.from(tableEl.querySelectorAll<HTMLElement>('[data-row-index]'));
    const el = refreshedRows.find(r => Number(r.dataset['rowIndex']) === clampedIndex);
    if (!el) return;

    el.focus();
    if (typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  private syncPlayerCardRow(player: Player | Goalie, focus: boolean): void {
    const index = this.dataSource.data.findIndex((row) => 'id' in row && row.id === player.id);
    const element = this.tableRootRef?.nativeElement.querySelector<HTMLElement>(
      `[data-row-index="${index}"]`,
    );
    if (!element) return;

    this.activeRowIndex = index;
    this.cdr.detectChanges();
    if (focus) element.focus();
    element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
}
