import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { TRANSLATE_IMPORTS } from '@shared/translate/translate-imports';

import { ApiService, EntryDraftTeamGroup } from '@services/api.service';
import { FooterVisibilityService } from '@services/footer-visibility.service';
import { SettingsService } from '@services/settings.service';
import { SectionJumpNavComponent } from '@shared/section-jump-nav/section-jump-nav.component';
import { scrollToSection } from '@shared/section-jump-nav/section-jump-nav.utils';
import { TableCardComponent } from '@shared/table-card/table-card.component';
import { TableCardRow } from '@shared/table-card/table-card.types';
import { deriveTiedRanks, tableCardRankLabel } from '@shared/utils/rank.utils';

import {
  DRAFT_STATISTICS_CARD_IDS,
  DraftStatisticsCardId,
  DRAFT_STATISTICS_SECTIONS,
} from './draft-statistics.constants';

const PAGE_SIZE = 10;
const draftStatisticNumberFormatter = new Intl.NumberFormat('fi-FI', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const draftStatisticPercentFormatter = new Intl.NumberFormat('fi-FI', {
  style: 'percent',
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

type SortDirection = 'asc' | 'desc';

type DraftStatisticDefinition = {
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly valueColumnLabelKey: string;
  readonly direction: SortDirection;
  readonly valueFor: (group: EntryDraftTeamGroup) => number | null;
  readonly formatValue?: (value: number) => number | string;
};

type DraftStatisticSourceRow = {
  readonly teamId: string;
  readonly teamName: string;
  readonly value: number | string;
  readonly rawValue: number;
};

const draftStatisticsSectionDefinitions = DRAFT_STATISTICS_SECTIONS.map((section) => ({
  ...section,
  anchorId: `draft-statistics-section-${section.id}`,
  headingId: `draft-statistics-section-${section.id}-heading`,
}));

const draftStatisticDefinitions: Record<DraftStatisticsCardId, DraftStatisticDefinition> = {
  'total-picks': {
    titleKey: 'draft.statistics.cards.totalPicks.title',
    descriptionKey: 'draft.statistics.cards.totalPicks.description',
    valueColumnLabelKey: 'draft.statistics.columns.pickCount',
    direction: 'desc',
    valueFor: (group) => group.summary.amounts.total,
  },
  'own-picks': {
    titleKey: 'draft.statistics.cards.ownPicks.title',
    descriptionKey: 'draft.statistics.cards.ownPicks.description',
    valueColumnLabelKey: 'draft.statistics.columns.pickCount',
    direction: 'desc',
    valueFor: (group) => group.summary.amounts.ownPicks,
  },
  'traded-picks': {
    titleKey: 'draft.statistics.cards.tradedPicks.title',
    descriptionKey: 'draft.statistics.cards.tradedPicks.description',
    valueColumnLabelKey: 'draft.statistics.columns.pickCount',
    direction: 'desc',
    valueFor: (group) => group.summary.amounts.tradedPicks,
  },
  'players-per-draft': {
    titleKey: 'draft.statistics.cards.playersPerDraft.title',
    descriptionKey: 'draft.statistics.cards.playersPerDraft.description',
    valueColumnLabelKey: 'draft.statistics.columns.average',
    direction: 'desc',
    valueFor: (group) => group.summary.amounts.playersPerDraftAverage,
    formatValue: (value) => draftStatisticNumberFormatter.format(value),
  },
  'average-position': {
    titleKey: 'draft.statistics.cards.averagePosition.title',
    descriptionKey: 'draft.statistics.cards.averagePosition.description',
    valueColumnLabelKey: 'draft.statistics.columns.turn',
    direction: 'asc',
    valueFor: (group) => group.summary.averageDraftPosition,
    formatValue: (value) => draftStatisticNumberFormatter.format(value),
  },
  'played-in-league': {
    titleKey: 'draft.statistics.cards.playedInLeague.title',
    descriptionKey: 'draft.statistics.cards.playedInLeague.description',
    valueColumnLabelKey: 'draft.statistics.columns.players',
    direction: 'desc',
    valueFor: (group) => group.summary.amounts.playedInLeague,
  },
  'played-in-league-percent': {
    titleKey: 'draft.statistics.cards.playedInLeaguePercent.title',
    descriptionKey: 'draft.statistics.cards.playedInLeaguePercent.description',
    valueColumnLabelKey: 'draft.statistics.columns.share',
    direction: 'desc',
    valueFor: (group) => group.summary.amounts.playedInLeaguePercent,
    formatValue: (value) => draftStatisticPercentFormatter.format(value),
  },
  'played-for-drafting-team-percent': {
    titleKey: 'draft.statistics.cards.playedForDraftingTeamPercent.title',
    descriptionKey: 'draft.statistics.cards.playedForDraftingTeamPercent.description',
    valueColumnLabelKey: 'draft.statistics.columns.share',
    direction: 'desc',
    valueFor: (group) => group.summary.amounts.playedForDraftingTeamPercent,
    formatValue: (value) => draftStatisticPercentFormatter.format(value),
  },
  'round-1': {
    titleKey: 'draft.statistics.cards.roundOne.title',
    descriptionKey: 'draft.statistics.cards.roundOne.description',
    valueColumnLabelKey: 'draft.statistics.columns.pickCount',
    direction: 'desc',
    valueFor: (group) => group.summary.rounds.first,
  },
  'round-2': {
    titleKey: 'draft.statistics.cards.roundTwo.title',
    descriptionKey: 'draft.statistics.cards.roundTwo.description',
    valueColumnLabelKey: 'draft.statistics.columns.pickCount',
    direction: 'desc',
    valueFor: (group) => group.summary.rounds.second,
  },
  'round-3': {
    titleKey: 'draft.statistics.cards.roundThree.title',
    descriptionKey: 'draft.statistics.cards.roundThree.description',
    valueColumnLabelKey: 'draft.statistics.columns.pickCount',
    direction: 'desc',
    valueFor: (group) => group.summary.rounds.third,
  },
  'round-4': {
    titleKey: 'draft.statistics.cards.roundFour.title',
    descriptionKey: 'draft.statistics.cards.roundFour.description',
    valueColumnLabelKey: 'draft.statistics.columns.pickCount',
    direction: 'desc',
    valueFor: (group) => group.summary.rounds.fourth,
  },
  'round-5': {
    titleKey: 'draft.statistics.cards.roundFive.title',
    descriptionKey: 'draft.statistics.cards.roundFive.description',
    valueColumnLabelKey: 'draft.statistics.columns.pickCount',
    direction: 'desc',
    valueFor: (group) => group.summary.rounds.fifth,
  },
};

@Component({
  selector: 'app-draft-statistics',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SectionJumpNavComponent, TableCardComponent, ...TRANSLATE_IMPORTS],
  templateUrl: './draft-statistics.component.html',
  styleUrl: './draft-statistics.component.scss',
})
export class DraftStatisticsComponent implements OnInit {
  private readonly document = inject(DOCUMENT);
  private readonly apiService = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly footerVisibilityService = inject(FooterVisibilityService);
  private readonly settingsService = inject(SettingsService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly translate = inject(TranslateService);
  private readonly draftGroups = signal<EntryDraftTeamGroup[]>([]);
  private readonly requestStatus = signal<'loading' | 'loaded' | 'error'>('loading');
  readonly loading = computed(() => this.requestStatus() === 'loading');
  readonly apiError = computed(() => this.requestStatus() === 'error');
  readonly pageSize = PAGE_SIZE;
  readonly jumpNavItems = draftStatisticsSectionDefinitions.map((section) => ({
    id: section.anchorId,
    labelKey: section.titleKey,
  }));

  private readonly rankedCards = computed(() => {
    const groups = this.draftGroups();
    return new Map(DRAFT_STATISTICS_CARD_IDS.map((id) => [
      id,
      this.rankRows(groups, draftStatisticDefinitions[id]),
    ]));
  });

  private readonly highlightSettings = computed(() => ({
    selectedTeamId: this.settingsService.selectedTeamIdSignal(),
    disabled: this.settingsService.disableSelectedTeamHighlightSignal(),
  }));

  private readonly pageOffsets = linkedSignal(() => {
    const { selectedTeamId, disabled } = this.highlightSettings();
    return new Map(Array.from(this.rankedCards(), ([id, rows]) => {
      const index = disabled ? -1 : rows.findIndex((row) => row.teamId === selectedTeamId);
      return [id, Math.floor(Math.max(index, 0) / PAGE_SIZE) * PAGE_SIZE];
    }));
  });

  readonly sections = computed(() => {
    const rankedCards = this.rankedCards();
    const offsets = this.pageOffsets();
    const { selectedTeamId, disabled } = this.highlightSettings();
    return draftStatisticsSectionDefinitions.map((section) => ({
      ...section,
      cards: section.cardIds.map((id) => {
        const allRows = rankedCards.get(id)!;
        const skip = offsets.get(id)!;
        const { titleKey, descriptionKey, valueColumnLabelKey } = draftStatisticDefinitions[id];
        return {
          id,
          titleKey,
          descriptionKey,
          valueColumnLabelKey,
          rows: allRows.slice(skip, skip + PAGE_SIZE).map((row): TableCardRow => ({
            key: `${id}:${row.teamId}`,
            rank: tableCardRankLabel(this.translate, row),
            primaryText: row.teamName,
            value: row.value,
            emphasized: !disabled && row.teamId === selectedTeamId,
          })),
          skip,
          total: allRows.length,
        };
      }),
    }));
  });

  ngOnInit(): void {
    const footerVisibilityCycle = this.footerVisibilityService.currentCycle();

    if (!isPlatformBrowser(this.platformId)) {
      this.footerVisibilityService.markReady(footerVisibilityCycle);
      return;
    }

    this.apiService.getEntryDrafts()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (groups) => {
          this.draftGroups.set(groups);
          this.requestStatus.set('loaded');
          this.footerVisibilityService.markReady(footerVisibilityCycle);
        },
        error: () => {
          this.draftGroups.set([]);
          this.requestStatus.set('error');
          this.footerVisibilityService.markReady(footerVisibilityCycle);
        },
      });
  }

  scrollToSection(anchorId: string): void {
    scrollToSection(this.document, this.platformId, anchorId);
  }

  loadPreviousPage(cardId: DraftStatisticsCardId): void {
    this.updateCardPage(cardId, -PAGE_SIZE);
  }

  loadNextPage(cardId: DraftStatisticsCardId): void {
    this.updateCardPage(cardId, PAGE_SIZE);
  }

  private rankRows(groups: EntryDraftTeamGroup[], definition: DraftStatisticDefinition) {
    return deriveTiedRanks(
      groups
        .map((group) => this.buildSourceRow(group, definition))
        .filter((row) => row !== null)
        .sort((left, right) => this.compareRows(left, right, definition.direction)),
      (left, right) => left.rawValue === right.rawValue,
    );
  }

  private buildSourceRow(
    group: EntryDraftTeamGroup,
    definition: DraftStatisticDefinition,
  ): DraftStatisticSourceRow | null {
    const rawValue = definition.valueFor(group);

    if (rawValue === null) {
      return null;
    }

    return {
      teamId: group.team.id,
      teamName: group.team.name,
      value: definition.formatValue ? definition.formatValue(rawValue) : rawValue,
      rawValue,
    };
  }

  private compareRows(
    left: DraftStatisticSourceRow,
    right: DraftStatisticSourceRow,
    direction: SortDirection,
  ): number {
    const valueDifference = direction === 'asc'
      ? left.rawValue - right.rawValue
      : right.rawValue - left.rawValue;

    if (valueDifference !== 0) {
      return valueDifference;
    }

    return left.teamName.localeCompare(right.teamName, 'fi');
  }

  private updateCardPage(cardId: DraftStatisticsCardId, offset: number): void {
    const total = this.rankedCards().get(cardId)!.length;
    const maxSkip = Math.floor(Math.max(total - 1, 0) / PAGE_SIZE) * PAGE_SIZE;
    this.pageOffsets.update((offsets) => {
      const skip = offsets.get(cardId)!;
      const nextSkip = Math.min(Math.max(skip + offset, 0), maxSkip);
      return new Map(offsets).set(cardId, nextSkip);
    });
  }
}
