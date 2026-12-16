import { isPlatformBrowser } from "@angular/common";
import { Injectable, PLATFORM_ID, inject } from "@angular/core";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { HttpParams } from "@angular/common/http";
import { Observable, of, throwError } from "rxjs";
import { catchError, finalize, shareReplay, tap } from "rxjs/operators";
import { CacheService } from "./cache.service";
import { environment } from "../../environments/environment";
import type { components } from './api.types.generated';

// Generated from OpenAPI spec — run `npm run generate:types` to update
export type Season                  = components['schemas']['Season'];
export type PlayerSeasonStats       = components['schemas']['PlayerSeasonData'];
export type GoalieSeasonStats       = components['schemas']['GoalieSeasonData'];
export type Team                    = components['schemas']['Team'];
export type RegularLeaderboardEntry = components['schemas']['RegularLeaderboardEntry'];
export type PlayoffLeaderboardEntry = components['schemas']['PlayoffLeaderboardEntry'];
export type TransactionLeaderboardEntry = components['schemas']['TransactionLeaderboardEntry'];
export type FinalsLeaderboardEntry = components['schemas']['FinalsLeaderboardEntry'];
export type FinalsLeaderboardTeam = components['schemas']['FinalsLeaderboardTeam'];
export type FinalsLeaderboardCategory = components['schemas']['FinalsLeaderboardCategory'];
export type FinalsLeaderboardRates = components['schemas']['FinalsLeaderboardRates'];
export type FinalsStatKey = components['schemas']['FinalsStatKey'];
export type CategoryDashboardResponse = components['schemas']['CategoryDashboardResponse'];
export type CategoryDashboardTeam = components['schemas']['CategoryDashboardTeam'];
export type CategoryDashboardValue = components['schemas']['CategoryDashboardValue'];
export type CategoryDashboardDefinition = components['schemas']['CategoryDashboardDefinition'];
export type CategoryPlayerContribution = components['schemas']['CategoryPlayerContribution'];
export type CategoryGoalieContribution = components['schemas']['CategoryGoalieContribution'];
export type CareerPlayerListItem    = components['schemas']['CareerPlayerListItem'];
export type CareerGoalieListItem    = components['schemas']['CareerGoalieListItem'];
export type CareerPlayerProfile = components['schemas']['CareerPlayerProfile'];
export type CareerGoalieProfile = components['schemas']['CareerGoalieProfile'];
export type CareerPlayer            = components['schemas']['CareerPlayer'];
export type CareerGoalie            = components['schemas']['CareerGoalie'];
export type CareerHistory          = components['schemas']['CareerHistory'];
export type TradeDetail            = components['schemas']['TradeDetail'];

export class ApiRequestError extends Error {
  constructor(readonly status: number) {
    super('Something went wrong with the API!');
  }
}
export type CareerHighlightType     = components['schemas']['CareerHighlightType'];
export type CareerHighlightTeam     = components['schemas']['CareerHighlightTeam'];
export type CareerTeamCountHighlightItem = components['schemas']['CareerTeamCountHighlightItem'];
export type CareerSameTeamHighlightItem = components['schemas']['CareerSameTeamHighlightItem'];
export type CareerStanleyCupHighlightItem = components['schemas']['CareerStanleyCupHighlightItem'];
export type CareerReunionHighlightItem = components['schemas']['CareerReunionHighlightItem'];
export type CareerStashHighlightItem = components['schemas']['CareerStashHighlightItem'];
export type CareerRegularGrinderHighlightItem =
  components['schemas']['CareerRegularGrinderHighlightItem'];
export type CareerTransactionHighlightItem =
  components['schemas']['CareerTransactionHighlightItem'];
export type CareerTeamCountHighlightPage = components['schemas']['CareerTeamCountHighlightPage'];
export type CareerSameTeamHighlightPage = components['schemas']['CareerSameTeamHighlightPage'];
export type CareerStanleyCupHighlightPage = components['schemas']['CareerStanleyCupHighlightPage'];
export type CareerReunionHighlightPage = components['schemas']['CareerReunionHighlightPage'];
export type CareerStashHighlightPage = components['schemas']['CareerStashHighlightPage'];
export type CareerRegularGrinderHighlightPage =
  components['schemas']['CareerRegularGrinderHighlightPage'];
export type CareerTransactionHighlightPage =
  components['schemas']['CareerTransactionHighlightPage'];
export type CareerHighlightPage =
  | CareerTeamCountHighlightPage
  | CareerSameTeamHighlightPage
  | CareerStanleyCupHighlightPage
  | CareerReunionHighlightPage
  | CareerStashHighlightPage
  | CareerRegularGrinderHighlightPage
  | CareerTransactionHighlightPage;
export type ExpansionDraftGroup = components['schemas']['ExpansionDraftGroup'];
export type DraftTeamRef = components['schemas']['DraftTeamRef'];
export type DraftPick = components['schemas']['DraftPick'];
export type OpeningDraftPick = components['schemas']['OpeningDraftPick'];
export type OpeningDraftTeamGroup = components['schemas']['OpeningDraftTeamGroup'];
export type EntryDraftSeasonGroup = components['schemas']['EntryDraftSeasonGroup'];
export type EntryDraftHighestPickItem = components['schemas']['EntryDraftHighestPickItem'];
export type EntryDraftHighestPick = components['schemas']['EntryDraftHighestPick'];
export type EntryDraftAmountsSummary = components['schemas']['EntryDraftAmountsSummary'];
export type EntryDraftRoundsSummary = components['schemas']['EntryDraftRoundsSummary'];
export type EntryDraftTeamSummary = components['schemas']['EntryDraftTeamSummary'];
export type EntryDraftTeamGroup = components['schemas']['EntryDraftTeamGroup'];

// Player includes frontend-only augmentation fields not present in the API spec.
// seasons is made optional to match single-season endpoint usage (spec: CombinedPlayer has required seasons).
export type Player = Omit<components['schemas']['CombinedPlayer'], 'seasons'> & {
  seasons?: components['schemas']['PlayerSeasonData'][];
  // Preserved original scores when position filter transforms the data
  _originalScore?: number;
  _originalScoreAdjustedByGames?: number;
};

// seasons is made optional to match single-season endpoint usage (spec: CombinedGoalie has required seasons).
export type Goalie = Omit<components['schemas']['CombinedGoalie'], 'seasons'> & {
  seasons?: components['schemas']['GoalieSeasonData'][];
};

// Player scores object (0-100 normalized rankings per stat)
export type PlayerScores = {
  goals: number;
  assists: number;
  points: number;
  plusMinus: number;
  penalties: number;
  shots: number;
  ppp: number;
  shp: number;
  hits: number;
  blocks: number;
};

// Player position type
export type PlayerPosition = "F" | "D";

// Goalie scores object for combined endpoint
export type GoalieScoresCombined = {
  wins: number;
  saves: number;
  shutouts: number;
};

// Goalie scores object for season endpoint (includes gaa/savePercent)
export type GoalieScoresSeason = GoalieScoresCombined & {
  gaa: number;
  savePercent: number;
};

export type ReportType = "regular" | "playoffs" | "both";

export type ApiParams = {
  reportType?: ReportType;
  season?: number;
  teamId?: string;
  startFrom?: number;
};

export type LastModifiedResponse = {
  lastModified: string;
};

@Injectable({
  providedIn: "root", // Provides service globally
})
export class ApiService {
  private http = inject(HttpClient);
  private cacheService = inject(CacheService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly API_URL = environment.apiUrl;

  private readonly statsTtlMs = 30_000;
  private readonly inFlightRequests = new Map<string, Observable<unknown>>();

  // Fetching available teams
  getTeams(): Observable<Team[]> {
    return this.handleRequest<Team[]>("teams");
  }

  // Fetch last modified information for the backend data
  getLastModified(): Observable<LastModifiedResponse> {
    return this.handleRequest<LastModifiedResponse>("last-modified");
  }

  // Fetching regular season leaderboard data
  getLeaderboardRegular(): Observable<RegularLeaderboardEntry[]> {
    return this.handleRequest<RegularLeaderboardEntry[]>("leaderboard/regular");
  }

  // Fetching playoffs leaderboard data
  getLeaderboardPlayoffs(): Observable<PlayoffLeaderboardEntry[]> {
    return this.handleRequest<PlayoffLeaderboardEntry[]>("leaderboard/playoffs");
  }

  // Fetching transaction leaderboard data
  getLeaderboardTransactions(): Observable<TransactionLeaderboardEntry[]> {
    return this.handleRequest<TransactionLeaderboardEntry[]>("leaderboard/transactions");
  }

  // Fetching finals leaderboard data
  getLeaderboardFinals(): Observable<FinalsLeaderboardEntry[]> {
    return this.handleRequest<FinalsLeaderboardEntry[]>('leaderboard/finals');
  }

  getCategoryDashboard(season?: number): Observable<CategoryDashboardResponse> {
    const queryParams = season === undefined ? undefined : { season: String(season) };
    return this.handleRequest<CategoryDashboardResponse>(
      'leaderboard/categories',
      queryParams,
    );
  }

  // Fetching available seasons
  getSeasons(
    reportType: ReportType = "regular",
    teamId?: string,
    startFrom?: number,
  ): Observable<Season[]> {
    const normalizedTeamId = this.normalizeTeamId(teamId);
    return this.handleRequest<Season[]>(
      `seasons/${reportType}`,
      this.queryParams(normalizedTeamId, startFrom),
    );
  }

  // Fetching players data
  getPlayerData(params: ApiParams): Observable<Player[]> {
    const { reportType = "regular", season, teamId, startFrom } = params;
    const normalizedTeamId = this.normalizeTeamId(teamId);
    const startFromForRequest = season ? undefined : startFrom;
    const path = season
      ? `players/season/${reportType}/${season}`
      : `players/combined/${reportType}`;

    return this.handleRequest<Player[]>(
      path,
      this.queryParams(normalizedTeamId, startFromForRequest),
      this.statsTtlMs,
    );
  }

  // Fetching goalies data
  getGoalieData(params: ApiParams): Observable<Goalie[]> {
    const { reportType = "regular", season, teamId, startFrom } = params;
    const normalizedTeamId = this.normalizeTeamId(teamId);
    const startFromForRequest = season ? undefined : startFrom;
    const path = season
      ? `goalies/season/${reportType}/${season}`
      : `goalies/combined/${reportType}`;

    return this.handleRequest<Goalie[]>(
      path,
      this.queryParams(normalizedTeamId, startFromForRequest),
      this.statsTtlMs,
    );
  }

  getCareerPlayers(): Observable<CareerPlayerListItem[]> {
    return this.handleRequest<CareerPlayerListItem[]>('career/players');
  }

  getCareerGoalies(): Observable<CareerGoalieListItem[]> {
    return this.handleRequest<CareerGoalieListItem[]>('career/goalies');
  }

  getCareerHighlights(
    type: CareerHighlightType,
    skip = 0,
    take: components['parameters']['take'] = 10,
  ): Observable<CareerHighlightPage> {
    return this.handleRequest<CareerHighlightPage>(
      `career/highlights/${type}`,
      {
        skip: String(skip),
        take: String(take),
      },
    );
  }

  getCareerPlayer(id: string): Observable<CareerPlayerProfile> {
    return this.handleRequest<CareerPlayerProfile>(`career/player/${encodeURIComponent(id)}`);
  }

  getCareerGoalie(id: string): Observable<CareerGoalieProfile> {
    return this.handleRequest<CareerGoalieProfile>(`career/goalie/${encodeURIComponent(id)}`);
  }

  getCareerHistory(id: string): Observable<CareerHistory> {
    return this.handleRequest<CareerHistory>(`career/history/${encodeURIComponent(id)}`);
  }

  getTradeDetail(id: string): Observable<TradeDetail> {
    return this.handleRequest<TradeDetail>(`transactions/trades/${encodeURIComponent(id)}`);
  }

  getExpansionDrafts(): Observable<ExpansionDraftGroup[]> {
    return this.handleRequest<ExpansionDraftGroup[]>('draft/expansion');
  }

  getOpeningDrafts(): Observable<OpeningDraftTeamGroup[]> {
    return this.handleRequest<OpeningDraftTeamGroup[]>('draft/original');
  }

  getEntryDrafts(): Observable<EntryDraftTeamGroup[]> {
    return this.handleRequest<EntryDraftTeamGroup[]>('draft/entry');
  }

  // Helper to get data from cache or make API call
  private handleRequest<T>(
    path: string,
    queryParams?: Record<string, string>,
    ttlMs?: number,
  ): Observable<T> {
    if (!isPlatformBrowser(this.platformId)) {
      return throwError(() => new Error("Server prerender skips API requests."));
    }

    const requestKey = this.buildRequestKey(path, queryParams);
    const cachedData = this.cacheService.get<T>(requestKey);
    if (cachedData !== null) return of(cachedData);

    const existingInFlight = this.inFlightRequests.get(requestKey);
    if (existingInFlight) return existingInFlight as Observable<T>;

    const params = queryParams
      ? new HttpParams({ fromObject: queryParams })
      : undefined;

    const request$ = this.http
      .get<T>(`${this.API_URL}/${path}`, { params })
      .pipe(
        tap((data) => this.cacheService.set(requestKey, data, ttlMs)),
        catchError(this.handleError),
        finalize(() => this.inFlightRequests.delete(requestKey)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );

    this.inFlightRequests.set(requestKey, request$);
    return request$;
  }

  private buildRequestKey(
    path: string,
    queryParams?: Record<string, string>,
  ): string {
    if (!queryParams) return path;

    const keys = Object.keys(queryParams).sort();

    const query = keys
      .map((key) => {
        const value = queryParams[key];
        return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
      })
      .join("&");

    return `${path}?${query}`;
  }

  private normalizeTeamId(teamId?: string): string | undefined {
    if (!teamId) return undefined;
    return teamId === "1" ? undefined : teamId;
  }

  private queryParams(
    teamId?: string,
    startFrom?: number,
  ): Record<string, string> | undefined {
    const params: Record<string, string> = {};
    if (teamId) params["teamId"] = teamId;
    if (startFrom !== undefined && Number.isFinite(startFrom)) {
      params["startFrom"] = String(startFrom);
    }

    return Object.keys(params).length > 0 ? params : undefined;
  }

  // Error handling function
  private handleError(error: HttpErrorResponse) {
    console.error("API Error:", error);
    return throwError(() => new ApiRequestError(error.status));
  }
}
