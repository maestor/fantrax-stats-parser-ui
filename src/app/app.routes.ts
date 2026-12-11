import { Routes } from '@angular/router';
import type { StatsContext } from '@shared/types/context.types';
import { RouteSeoData } from '@shared/utils/seo.utils';
import type { CareerListKind } from './career/career-list-state.service';

const careerSeo: RouteSeoData = {
  sectionKey: 'nav.playerCareers',
};

const leaderboardsSeo: RouteSeoData = {
  sectionKey: 'nav.leaderboards',
};

const draftSeo: RouteSeoData = {
  sectionKey: 'nav.drafts',
};

const playerStatsSeo: RouteSeoData = {
  sectionKey: 'nav.hockeyPlayerStats',
  tabKey: 'link.playerStats',
};

const goalieStatsSeo: RouteSeoData = {
  sectionKey: 'nav.hockeyPlayerStats',
  tabKey: 'link.goalieStats',
};

const categoryStatsSeo: RouteSeoData = {
  sectionKey: 'nav.hockeyPlayerStats',
  tabKey: 'link.categoryStats',
};

export const routes: Routes = [
  {
    path: 'leaderboards',
    data: {
      seo: leaderboardsSeo,
    },
    loadComponent: () =>
      import('./leaderboards/leaderboards.component').then(
        (m) => m.LeaderboardsComponent
      ),
    children: [
      {
        path: '',
        redirectTo: 'regular',
        pathMatch: 'full',
      },
      {
        path: 'regular',
        data: {
          seo: {
            tabKey: 'leaderboards.tabs.regular',
          } satisfies RouteSeoData,
        },
        loadComponent: () =>
          import('./leaderboards/regular/leaderboard-regular.component').then(
            (m) => m.LeaderboardRegularComponent
          ),
      },
      {
        path: 'playoffs',
        data: {
          seo: {
            tabKey: 'leaderboards.tabs.playoffs',
          } satisfies RouteSeoData,
        },
        loadComponent: () =>
          import('./leaderboards/playoffs/leaderboard-playoffs.component').then(
            (m) => m.LeaderboardPlayoffsComponent
          ),
      },
      {
        path: 'transactions',
        data: {
          seo: {
            tabKey: 'leaderboards.tabs.transactions',
          } satisfies RouteSeoData,
        },
        loadComponent: () =>
          import('./leaderboards/transactions/leaderboard-transactions.component').then(
            (m) => m.LeaderboardTransactionsComponent
          ),
      },
      {
        path: 'finals',
        data: {
          seo: {
            tabKey: 'leaderboards.tabs.finals',
          } satisfies RouteSeoData,
        },
        loadComponent: () =>
          import('./leaderboards/finals/leaderboard-finals.component').then(
            (m) => m.LeaderboardFinalsComponent
          ),
      },
      { path: 'categories', redirectTo: '/category-stats', pathMatch: 'full' },
    ],
  },
  {
    path: 'career',
    data: {
      seo: careerSeo,
    },
    loadComponent: () => import('./career/career.component').then((m) => m.CareerComponent),
    children: [
      {
        path: '',
        redirectTo: 'players',
        pathMatch: 'full',
      },
      {
        path: 'players/:slug',
        data: { careerKind: 'player', seo: { tabKey: 'career.tabs.players' } satisfies RouteSeoData },
        loadComponent: () => import('./career/detail/career-detail/career-detail.component').then((m) => m.CareerDetailComponent),
      },
      {
        path: 'goalies/:slug',
        data: { careerKind: 'goalie', seo: { tabKey: 'career.tabs.goalies' } satisfies RouteSeoData },
        loadComponent: () => import('./career/detail/career-detail/career-detail.component').then((m) => m.CareerDetailComponent),
      },
      {
        path: 'players',
        data: {
          careerListKind: 'players' satisfies CareerListKind,
          seo: {
            tabKey: 'career.tabs.players',
          } satisfies RouteSeoData,
        },
        loadComponent: () =>
          import('./career/list/career-list.component').then(
            (m) => m.CareerListComponent
          ),
      },
      {
        path: 'goalies',
        data: {
          careerListKind: 'goalies' satisfies CareerListKind,
          seo: {
            tabKey: 'career.tabs.goalies',
          } satisfies RouteSeoData,
        },
        loadComponent: () =>
          import('./career/list/career-list.component').then(
            (m) => m.CareerListComponent
          ),
      },
      {
        path: 'highlights',
        data: {
          seo: {
            tabKey: 'career.tabs.highlights',
          } satisfies RouteSeoData,
        },
        loadComponent: () =>
          import('./career/highlights/career-highlights.component').then(
            (m) => m.CareerHighlightsComponent
          ),
      },
    ],
  },
  {
    path: 'draft',
    data: {
      seo: draftSeo,
    },
    loadComponent: () => import('./draft/draft.component').then((m) => m.DraftComponent),
    children: [
      {
        path: '',
        redirectTo: 'entry-drafts',
        pathMatch: 'full',
      },
      {
        path: 'entry-drafts',
        data: {
          seo: {
            tabKey: 'draft.tabs.entryDrafts',
          } satisfies RouteSeoData,
        },
        loadComponent: () =>
          import('./draft/entry-drafts/entry-drafts.component').then(
            (m) => m.EntryDraftsComponent
          ),
      },
      {
        path: 'opening-draft',
        data: {
          seo: {
            tabKey: 'draft.tabs.openingDraft',
          } satisfies RouteSeoData,
        },
        loadComponent: () =>
          import('./draft/opening-draft/opening-draft.component').then(
            (m) => m.OpeningDraftComponent
          ),
      },
      {
        path: 'expansion-drafts',
        data: {
          seo: { tabKey: 'draft.tabs.expansionDrafts' } satisfies RouteSeoData,
        },
        loadComponent: () =>
          import('./draft/expansion-drafts/expansion-drafts.component').then(
            (m) => m.ExpansionDraftsComponent
          ),
      },
      {
        path: 'statistics',
        data: {
          seo: {
            tabKey: 'draft.tabs.statistics',
          } satisfies RouteSeoData,
        },
        loadComponent: () =>
          import('./draft/statistics/draft-statistics.component').then(
            (m) => m.DraftStatisticsComponent
          ),
      },
    ],
  },
  {
    path: '',
    loadComponent: () =>
      import('./dashboard-shell/dashboard-shell.component').then(
        (m) => m.DashboardShellComponent
      ),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./dashboard-stats/dashboard-stats.component').then(
            (m) => m.DashboardStatsComponent
          ),
        pathMatch: 'full',
      },
      {
        path: 'player-stats',
        data: {
          seo: playerStatsSeo,
        },
        loadComponent: () =>
          import('./dashboard-stats/dashboard-stats.component').then(
            (m) => m.DashboardStatsComponent
          ),
      },
      {
        path: 'goalie-stats',
        data: {
          statsContext: 'goalie' satisfies StatsContext,
          seo: goalieStatsSeo,
        },
        loadComponent: () =>
          import('./dashboard-stats/dashboard-stats.component').then(
            (m) => m.DashboardStatsComponent
        ),
      },
      {
        path: 'category-stats',
        data: {
          seo: categoryStatsSeo,
        },
        loadComponent: () =>
          import('./category-stats/team-category-stats.component').then(
            (m) => m.TeamCategoryStatsComponent
          ),
      },
      {
        path: 'player/:teamSlug/:playerSlug/:season',
        data: {
          seo: playerStatsSeo,
        },
        loadComponent: () =>
          import('./player-route/player-route.component').then(
            (m) => m.PlayerRouteComponent
          ),
      },
      {
        path: 'player/:teamSlug/:playerSlug',
        data: {
          seo: playerStatsSeo,
        },
        loadComponent: () =>
          import('./player-route/player-route.component').then(
            (m) => m.PlayerRouteComponent
          ),
      },
      {
        path: 'goalie/:teamSlug/:goalieSlug/:season',
        data: {
          seo: goalieStatsSeo,
        },
        loadComponent: () =>
          import('./goalie-route/goalie-route.component').then(
            (m) => m.GoalieRouteComponent
          ),
      },
      {
        path: 'goalie/:teamSlug/:goalieSlug',
        data: {
          seo: goalieStatsSeo,
        },
        loadComponent: () =>
          import('./goalie-route/goalie-route.component').then(
            (m) => m.GoalieRouteComponent
          ),
      },
      {
        path: '**',
        redirectTo: '',
        pathMatch: 'full',
      },
    ],
  },
  { path: '**', redirectTo: '', pathMatch: 'full' },
];
