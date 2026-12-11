import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  computed,
  OnChanges,
  SimpleChanges,
  inject,
  input,
  output,
  ChangeDetectionStrategy
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgClass } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSort, MatSortModule, SortDirection } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatIconModule } from '@angular/material/icon';
import { TRANSLATE_IMPORTS } from '@shared/translate/translate-imports';

import { Column, ColumnIcon } from '@shared/column.types';
import { formatStatDisplayValue } from '@shared/utils/stat-value-format.utils';
import { TableRow } from './stats-table.component';

const ROW_NUMBER_COLUMN = '__rowNumber';
const DEFAULT_ROW_HEIGHT = 52;

export interface VirtualTableBrowseState {
  search: string;
  sortColumn: string;
  sortDirection: SortDirection;
  activeId: string;
  scrollOffset: number;
}

@Component({
  selector: 'app-virtual-table',
  host: {
    '(window:resize)': 'onWindowResize()',
  },
  imports: [
    NgClass,
    RouterLink,
    ScrollingModule,
    ...TRANSLATE_IMPORTS,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSortModule,
    MatTooltipModule,
    MatIconModule,
  ],
  templateUrl: './virtual-table.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './virtual-table.component.scss',
})
export class VirtualTableComponent implements AfterViewInit, OnChanges {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly data = input.required<TableRow[]>();
  readonly columns = input.required<Column[]>();
  readonly defaultSortColumn = input('name');
  readonly loading = input(false);
  readonly apiError = input(false);
  readonly searchLabelKey = input('table.playerSearch');
  readonly formatCell = input<
    ((row: TableRow, column: string, value: number | string | undefined) => string) | undefined
  >(undefined);
  readonly rowLink = input<((row: TableRow) => string[]) | null>(null);
  readonly browseState = input<VirtualTableBrowseState | null>(null);
  readonly browseStateChange = output<VirtualTableBrowseState>();
  private restoredBrowseState = false;

  @ViewChild(MatSort) sort?: MatSort;
  @ViewChild(CdkVirtualScrollViewport) viewport?: CdkVirtualScrollViewport;
  @ViewChild(CdkVirtualScrollViewport, { read: ElementRef })
  viewportElementRef?: ElementRef<HTMLElement>;
  @ViewChild('searchInput', { read: ElementRef }) searchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('tableRoot', { read: ElementRef }) tableRootRef?: ElementRef<HTMLElement>;

  readonly rowHeight = DEFAULT_ROW_HEIGHT;
  readonly instructionsId = 'career-table-instructions';

  activeRowIndex = 0;
  filteredRows: TableRow[] = [];
  headerScrollbarOffset = 0;

  readonly gridLayout = computed(() => {
    const fields = [ROW_NUMBER_COLUMN, ...this.columns().map((column) => column.field)];
    const tracks = fields.map((field) => this.resolveColumnTrack(field));
    return {
      minWidth: tracks.reduce((sum, column) => sum + column.minWidth, 0),
      templateColumns: tracks.map((column) => column.track).join(' '),
    };
  });

  private filterValue = '';
  private initialized = false;
  private resizeRafId: ReturnType<typeof requestAnimationFrame> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.resizeRafId !== null) cancelAnimationFrame(this.resizeRafId);
    });
  }

  ngOnChanges(changes: SimpleChanges<VirtualTableComponent>): void {
    if (changes.defaultSortColumn) {
      this.applyDefaultSort();
    }

    if (changes.data || changes.defaultSortColumn) {
      this.recomputeRows(true);
    }

    if (changes.data || changes.browseState) {
      this.restoreBrowseState();
    }
  }

  ngAfterViewInit(): void {
    this.initialized = true;

    if (this.sort) {
      this.applyDefaultSort();
      this.sort.sortChange
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.recomputeRows(false));
    }

    this.recomputeRows(false);
    queueMicrotask(() => this.syncViewportMetrics());
    this.cdr.detectChanges();
    this.restoreBrowseState();
  }

  onWindowResize(): void {
    if (this.resizeRafId !== null) cancelAnimationFrame(this.resizeRafId);
    this.resizeRafId = requestAnimationFrame(() => {
      this.resizeRafId = null;
      this.syncViewportMetrics();
    });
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

  getCellValue(row: TableRow, field: string): number | string | undefined {
    return ((row as Record<string, unknown>)[field] ?? undefined) as number | string | undefined;
  }

  formatValue(row: TableRow, field: string): string {
    const value = this.getCellValue(row, field);
    const formatter = this.formatCell();
    return formatter ? formatter(row, field, value) : formatStatDisplayValue(field, value);
  }

  filterItems(event: Event): void {
    this.filterValue = (event.target as HTMLInputElement).value.trim().toLowerCase();
    this.recomputeRows(true);
  }

  onSearchKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown' || this.filteredRows.length === 0) {
      return;
    }

    event.preventDefault();
    this.focusRow(this.activeRowIndex);
  }

  onHeaderKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowDown':
        if (this.filteredRows.length === 0) return;
        event.preventDefault();
        this.focusRow(0);
        return;
      case 'ArrowUp':
        if (!this.searchInput) return;
        event.preventDefault();
        this.searchInput.nativeElement.focus();
        return;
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

  onRowKeydown(event: KeyboardEvent, index: number): void {
    switch (event.key) {
      case 'Enter':
      case ' ':
        if (!this.rowLink()) return;
        if (event.key === 'Enter' && event.target instanceof Element && event.target.closest('a')) return;
        event.preventDefault();
        (event.currentTarget as HTMLElement).querySelector<HTMLAnchorElement>('a')?.click();
        return;
      case 'PageDown':
        event.preventDefault();
        this.focusRow(index + 10);
        return;
      case 'PageUp':
        event.preventDefault();
        this.focusRow(index - 10);
        return;
      case 'ArrowDown':
        event.preventDefault();
        this.focusRow(index + 1);
        return;
      case 'ArrowUp':
        event.preventDefault();
        this.focusRow(index - 1);
        return;
      case 'Home':
        event.preventDefault();
        this.focusRow(0);
        return;
      case 'End':
        event.preventDefault();
        this.focusRow(this.filteredRows.length - 1);
        return;
      default:
        return;
    }
  }

  trackRow = (index: number, row: TableRow): string => {
    const keyValue = (row as Record<string, unknown>)['id'];
    return typeof keyValue === 'string' && keyValue.length > 0 ? keyValue : `${index}`;
  };

  onRowClick(event: MouseEvent): void {
    if (!this.rowLink() || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('a')) return;
    (event.currentTarget as HTMLElement).querySelector<HTMLAnchorElement>('a')?.click();
  }

  saveBrowseState(event: MouseEvent, row: TableRow, index: number): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    this.browseStateChange.emit({
      search: this.searchInput?.nativeElement.value ?? '',
      sortColumn: this.sort?.active ?? this.defaultSortColumn(),
      sortDirection: this.sort?.direction ?? 'asc',
      activeId: this.trackRow(index, row),
      scrollOffset: this.viewport?.measureScrollOffset() ?? 0,
    });
  }

  private restoreBrowseState(): void {
    const state = this.browseState();
    if (!state || this.restoredBrowseState || !this.initialized || !this.data().length) return;
    this.restoredBrowseState = true;
    this.filterValue = state.search.trim().toLowerCase();
    if (this.searchInput) this.searchInput.nativeElement.value = state.search;
    if (this.sort) { this.sort.active = state.sortColumn; this.sort.direction = state.sortDirection; }
    this.recomputeRows(false);
    const index = this.filteredRows.findIndex((row, rowIndex) => this.trackRow(rowIndex, row) === state.activeId);
    this.activeRowIndex = Math.max(0, index);
    this.cdr.detectChanges();
    requestAnimationFrame(() => {
      this.viewport?.scrollToOffset(state.scrollOffset);
      this.focusRow(this.activeRowIndex, false);
    });
  }

  private applyDefaultSort(): void {
    const column = this.defaultSortColumn();
    if (!this.sort || !column) {
      return;
    }

    this.sort.active = column;
    this.sort.direction = 'asc';
  }

  private recomputeRows(resetScroll: boolean): void {
    const filtered = this.data().filter((row) => this.matchesFilter(row));
    this.filteredRows = this.sortRows(filtered);
    this.activeRowIndex = Math.min(this.activeRowIndex, Math.max(0, this.filteredRows.length - 1));

    if (resetScroll) {
      this.activeRowIndex = 0;
      queueMicrotask(() => this.viewport?.scrollToIndex(0));
    }

    queueMicrotask(() => this.syncViewportMetrics());

    if (this.initialized) {
      this.cdr.detectChanges();
    }
  }

  private matchesFilter(row: TableRow): boolean {
    if (!this.filterValue) return true;

    return Object.entries(row as Record<string, unknown>)
      .filter(([key]) => key !== 'id')
      .some(([, value]) => String(value ?? '').toLowerCase().includes(this.filterValue));
  }

  private sortRows(rows: TableRow[]): TableRow[] {
    const active = this.sort?.active || this.defaultSortColumn();
    const direction = (this.sort?.direction || 'desc') as SortDirection;

    if (!active || !direction) {
      return [...rows];
    }

    const sorted = [...rows].sort((left, right) =>
      this.compareValues(this.getCellValue(left, active), this.getCellValue(right, active))
    );

    return direction === 'asc' ? sorted : sorted.reverse();
  }

  private compareValues(
    left: number | string | undefined,
    right: number | string | undefined,
  ): number {
    if (left == null && right == null) return 0;
    if (left == null) return 1;
    if (right == null) return -1;

    if (typeof left === 'number' && typeof right === 'number') {
      return left - right;
    }

    const leftNumber = Number(left);
    const rightNumber = Number(right);

    if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
      return leftNumber - rightNumber;
    }

    return String(left).localeCompare(String(right), 'fi', { sensitivity: 'base' });
  }

  private resolveColumnTrack(field: string): { minWidth: number; track: string } {
    switch (field) {
      case ROW_NUMBER_COLUMN:
        return { minWidth: 56, track: '56px' };
      case 'name':
      case 'teamName':
        return { minWidth: 180, track: 'minmax(180px, 2.4fr)' };
      case 'playerPosition':
      case 'position':
        return { minWidth: 64, track: '64px' };
      case 'firstSeason':
      case 'lastSeason':
        return { minWidth: 72, track: 'minmax(72px, 0.9fr)' };
      case 'seasonsOwned':
      case 'seasonsPlayedRegular':
      case 'seasonsPlayedPlayoffs':
      case 'teamsOwned':
      case 'teamsPlayedRegular':
      case 'teamsPlayedPlayoffs':
        return { minWidth: 82, track: 'minmax(82px, 1fr)' };
      case 'regularGames':
      case 'playoffGames':
        return { minWidth: 88, track: 'minmax(88px, 1.05fr)' };
      default:
        return { minWidth: 80, track: 'minmax(80px, 1fr)' };
    }
  }

  private syncViewportMetrics(): void {
    const viewportElement = this.viewportElementRef?.nativeElement;

    if (!viewportElement) {
      this.headerScrollbarOffset = 0;
      return;
    }

    const scrollbarWidth = viewportElement.offsetWidth - viewportElement.clientWidth;
    const nextOffset = Math.max(scrollbarWidth, 0);

    if (this.headerScrollbarOffset !== nextOffset) {
      this.headerScrollbarOffset = nextOffset;

      if (this.initialized) {
        this.cdr.detectChanges();
      }
    }
  }

  private focusRow(index: number, scroll = true): void {
    if (this.filteredRows.length === 0) return;

    const clampedIndex = Math.max(0, Math.min(index, this.filteredRows.length - 1));
    this.activeRowIndex = clampedIndex;
    if (scroll) this.viewport?.scrollToIndex(clampedIndex, 'auto');
    this.cdr.detectChanges();

    requestAnimationFrame(() => {
      const row = this.tableRootRef?.nativeElement.querySelector<HTMLElement>(
        `[data-row-index="${clampedIndex}"]`,
      );
      row?.focus();
    });
  }
}
