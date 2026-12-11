import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { careerProfilePath } from '@shared/utils/career-profile-url.utils';
import { TRANSLATE_IMPORTS } from '@shared/translate/translate-imports';

import { ApiService, CareerHighlightPage } from '@services/api.service';
import { FooterVisibilityService } from '@services/footer-visibility.service';
import { SectionJumpNavComponent } from '@shared/section-jump-nav/section-jump-nav.component';
import { scrollToSection } from '@shared/section-jump-nav/section-jump-nav.utils';
import { TableCardComponent } from '@shared/table-card/table-card.component';
import { TableCardRow } from '@shared/table-card/table-card.types';
import { deriveTiedRanks, tableCardRankLabel } from '@shared/utils/rank.utils';
import { formatPlayoffYear } from '@shared/utils/season.utils';

import { ActivateOnViewportDirective } from './activate-on-viewport.directive';
import {
  CAREER_HIGHLIGHT_SECTIONS,
  CareerHighlightsUiType,
} from './career-highlights.constants';
import { formatReunionDetailLines } from './career-highlights.utils';

const PAGE_SIZE = 10;

type HighlightCardConfig = {
  readonly translationKey: string;
  readonly valueColumnLabelKey: string;
  readonly valueColumnTooltipKey?: string;
  readonly descriptionRequiresParams?: false;
};

type HighlightCardState = {
  readonly status: 'deferred' | 'loading' | 'loaded' | 'error';
  readonly allRows: readonly TableCardRow[];
  readonly descriptionParams?: { readonly minAllowed: number };
  readonly skip: number;
  readonly total: number;
};

type HighlightIdentity = { id: string; name: string; position: string };
type TeamSeasonsHighlight = HighlightIdentity & {
  readonly team: { id: string; name: string };
  readonly seasonCount: number;
};

type HighlightRowFields = Pick<TableCardRow, 'key' | 'detailHeader' | 'detailLines' | 'detailTooltipClass'> & {
  readonly value: number;
};

const careerHighlightSectionDefinitions = CAREER_HIGHLIGHT_SECTIONS.map((section) => ({
  ...section,
  anchorId: `career-highlights-section-${section.id}`,
  headingId: `career-highlights-section-${section.id}-heading`,
}));

const highlightCards: Record<CareerHighlightsUiType, HighlightCardConfig> = {
  'most-teams-played': {
    translationKey: 'mostTeamsPlayed',
    valueColumnLabelKey: 'career.highlights.columns.teamCount',
  },
  'same-team-seasons-played': {
    translationKey: 'sameTeamSeasonsPlayed',
    valueColumnLabelKey: 'career.highlights.columns.seasonCount',
  },
  'most-teams-owned': {
    translationKey: 'mostTeamsOwned',
    valueColumnLabelKey: 'career.highlights.columns.teamCount',
  },
  'most-stanley-cups': {
    translationKey: 'mostStanleyCups',
    valueColumnLabelKey: '💍',
    valueColumnTooltipKey: 'career.highlights.columnHelp.cups',
  },
  'regular-grinder-without-playoffs': {
    translationKey: 'regularGrinderWithoutPlayoffs',
    valueColumnLabelKey: 'career.highlights.columns.games',
    descriptionRequiresParams: false,
  },
  'same-team-seasons-owned': {
    translationKey: 'sameTeamSeasonsOwned',
    valueColumnLabelKey: 'career.highlights.columns.seasonCount',
  },
  'reunion-king': {
    translationKey: 'reunionKing',
    valueColumnLabelKey: '♻️',
    valueColumnTooltipKey: 'career.highlights.columnHelp.reunions',
  },
  'stash-king': {
    translationKey: 'stashKing',
    valueColumnLabelKey: 'career.highlights.columns.seasonCount',
  },
  'most-trades': {
    translationKey: 'mostTrades',
    valueColumnLabelKey: '🤝',
    valueColumnTooltipKey: 'career.highlights.columnHelp.trades',
  },
  'most-claims': {
    translationKey: 'mostClaims',
    valueColumnLabelKey: '✅',
    valueColumnTooltipKey: 'career.highlights.columnHelp.claims',
  },
  'most-drops': {
    translationKey: 'mostDrops',
    valueColumnLabelKey: '❌',
    valueColumnTooltipKey: 'career.highlights.columnHelp.drops',
  },
};

const deferredCard: HighlightCardState = {
  status: 'deferred',
  allRows: [],
  skip: 0,
  total: 0,
};

@Component({
  selector: 'app-career-highlights',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActivateOnViewportDirective,
    SectionJumpNavComponent,
    TableCardComponent,
    ...TRANSLATE_IMPORTS,
  ],
  templateUrl: './career-highlights.component.html',
  styleUrl: './career-highlights.component.scss',
})
export class CareerHighlightsComponent implements OnInit {
  private readonly document = inject(DOCUMENT);
  private readonly apiService = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly footerVisibilityService = inject(FooterVisibilityService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly translate = inject(TranslateService);

  readonly pageSize = PAGE_SIZE;
  readonly jumpNavItems = careerHighlightSectionDefinitions.map((section) => ({
    id: section.anchorId,
    labelKey: section.titleKey,
  }));

  private readonly cards = signal<Partial<Record<CareerHighlightsUiType, HighlightCardState>>>({});

  readonly sections = computed(() => {
    const cards = this.cards();
    return careerHighlightSectionDefinitions.map((section) => ({
      ...section,
      cards: section.cardTypes.map((type) => {
        const config = highlightCards[type];
        const card = cards[type] ?? deferredCard;
        const key = `career.highlights.cards.${config.translationKey}`;
        return {
          type,
          state: {
            titleKey: `${key}.title`,
            descriptionKey: `${key}.description`,
            descriptionRequiresParams: config.descriptionRequiresParams ?? true,
            valueColumnLabelKey: config.valueColumnLabelKey,
            valueColumnTooltipKey: config.valueColumnTooltipKey,
            descriptionParams: card.descriptionParams,
            activated: card.status !== 'deferred',
            loading: card.status === 'loading',
            apiError: card.status === 'error',
            rows: card.allRows.slice(card.skip, card.skip + PAGE_SIZE),
            skip: card.skip,
            total: card.total,
          },
        };
      }),
    }));
  });

  private footerVisibilityCycle = 0;
  private footerMarkedReady = false;

  ngOnInit(): void {
    this.footerVisibilityCycle = this.footerVisibilityService.currentCycle();
  }

  scrollToSection(anchorId: string): void {
    scrollToSection(this.document, this.platformId, anchorId);
  }

  loadPreviousPage(type: CareerHighlightsUiType): void {
    this.changePage(type, -PAGE_SIZE);
  }

  loadNextPage(type: CareerHighlightsUiType): void {
    this.changePage(type, PAGE_SIZE);
  }

  private changePage(type: CareerHighlightsUiType, offset: number): void {
    const card = this.cards()[type];
    if (!card || card.status === 'loading') {
      return;
    }

    const skip = card.skip + offset;
    if (skip >= 0 && skip < card.total) {
      this.updateCard(type, { ...card, skip });
    }
  }

  activateCard(type: CareerHighlightsUiType): void {
    if (this.cards()[type]) {
      return;
    }

    this.updateCard(type, { ...deferredCard, status: 'loading' });
    this.apiService
      .getCareerHighlights(type, 0, 'all')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.updateCard(type, {
            status: 'loaded',
            allRows: this.normalizeRows(page),
            descriptionParams: page.type === 'regular-grinder-without-playoffs'
              ? undefined
              : { minAllowed: page.minAllowed },
            skip: 0,
            total: page.total,
          });
          this.markInitialLoadReady();
        },
        error: () => {
          this.updateCard(type, { ...this.cards()[type]!, status: 'error' });
          this.markInitialLoadReady();
        },
      });
  }

  private updateCard(type: CareerHighlightsUiType, card: HighlightCardState): void {
    this.cards.update((cards) => ({ ...cards, [type]: card }));
  }

  private normalizeRows(page: CareerHighlightPage): TableCardRow[] {
    switch (page.type) {
      case 'most-teams-played':
      case 'most-teams-owned':
        return this.rankRows(page.items, (item) => ({
          key: `${item.id}:${item.teams.map((team) => team.id).join(',')}`,
          value: item.teamCount,
          detailLines: item.teams.map((team) => team.name),
        }));
      case 'same-team-seasons-played':
      case 'same-team-seasons-owned':
      case 'stash-king':
        return this.rankRows<TeamSeasonsHighlight>(page.items, (item) => ({
          key: `${item.id}:${item.team.id}`,
          value: item.seasonCount,
          detailLines: [item.team.name],
        }));
      case 'most-stanley-cups':
        return this.rankRows(page.items, (item) => ({
          key: item.id,
          value: item.cupCount,
          detailLines: item.cups.map((cup) => `${formatPlayoffYear(cup.season)} ${cup.team.name}`),
        }));
      case 'reunion-king':
        return this.rankRows(page.items, (item) => ({
          key: `${item.id}:${item.team.id}`,
          value: item.reunionCount,
          detailHeader: item.team.name,
          detailLines: formatReunionDetailLines(
            item.reunions,
            {
              claim: this.translate.instant('career.highlights.reunionTypes.claim'),
              trade: this.translate.instant('career.highlights.reunionTypes.trade'),
            },
            this.translate.getCurrentLang() || this.translate.getFallbackLang() || 'fi',
          ),
          detailTooltipClass: 'table-card-tooltip--with-header',
        }));
      case 'regular-grinder-without-playoffs':
        return this.rankRows(page.items, (item) => ({
          key: item.id,
          value: item.regularGames,
          detailLines: item.teams.map((team) => team.name),
        }));
      case 'most-trades':
      case 'most-claims':
      case 'most-drops':
        return this.rankRows(page.items, (item) => ({
          key: `${page.type}:${item.id}`,
          value: item.transactionCount,
          detailLines: item.teams.map((team) => `${team.name} ${team.count}`),
        }));
      default:
        return [];
    }
  }

  private rankRows<T extends HighlightIdentity>(
    items: readonly T[],
    fieldsFor: (item: T) => HighlightRowFields,
  ): TableCardRow[] {
    const rows = items.map((item) => ({ item, ...fieldsFor(item) }));
    return deriveTiedRanks(rows, (left, right) => left.value === right.value)
      .map(({ item, displayRank, tieRank, ...fields }) => ({
        ...fields,
        rank: tableCardRankLabel(this.translate, { displayRank, tieRank }),
        primaryText: `${item.position} ${item.name}`,
        primaryLink: careerProfilePath(item.name, item.id, item.position === 'G' ? 'goalie' : 'player'),
        primaryLinkQueryParams: { from: 'career-highlights' },
        detailLabel: item.name,
      }));
  }

  private markInitialLoadReady(): void {
    if (this.footerMarkedReady) {
      return;
    }

    this.footerMarkedReady = true;
    this.footerVisibilityService.markReady(this.footerVisibilityCycle);
  }
}
