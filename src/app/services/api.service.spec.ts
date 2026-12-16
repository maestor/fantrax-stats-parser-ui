import { HttpErrorResponse, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { ApiRequestError, ApiService } from './api.service';

describe('ApiService', () => {
  let service: ApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideHttpClientTesting(),
        ApiService,
      ],
    });

    service = TestBed.inject(ApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    vi.restoreAllMocks();
  });

  it.each([
    ['players/combined/regular', () => service.getPlayerData({})],
    ['goalies/season/both/2024', () => service.getGoalieData({ reportType: 'both', season: 2024 })],
    ['players/combined/regular?teamId=2&startFrom=2023', () => service.getPlayerData({ teamId: '2', startFrom: 2023 })],
  ] as const)('refreshes %s on demand and shares the refresh', async (path, load) => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(0);
    const url = `http://localhost:3000/${path}`;
    const first = firstValueFrom<unknown>(load());
    httpMock.expectOne(url).flush([{ games: 1 }]);
    await expect(first).resolves.toEqual([{ games: 1 }]);
    now.mockReturnValue(29_999);
    await expect(firstValueFrom<unknown>(load())).resolves.toEqual([{ games: 1 }]);
    now.mockReturnValue(30_000);
    httpMock.expectNone(url);
    const refresh = [firstValueFrom<unknown>(load()), firstValueFrom<unknown>(load())];
    httpMock.expectOne(url).flush([{ games: 2 }]);
    await expect(Promise.all(refresh)).resolves.toEqual([[{ games: 2 }], [{ games: 2 }]]);
  });

  it('requests teams from the teams endpoint', async () => {
    const responsePromise = firstValueFrom(service.getTeams());

    const request = httpMock.expectOne('http://localhost:3000/teams');
    expect(request.request.method).toBe('GET');
    request.flush([{ id: '1', name: 'colorado', presentName: 'Colorado Avalanche' }]);

    await expect(responsePromise).resolves.toEqual([
      { id: '1', name: 'colorado', presentName: 'Colorado Avalanche' },
    ]);
  });

  it('keeps career identities and trade identifiers in their own encoded request paths', async () => {
    for (const [request, path] of [
      [() => service.getCareerPlayer('id/1'), 'career/player/id%2F1'],
      [() => service.getCareerGoalie('id/1'), 'career/goalie/id%2F1'],
      [() => service.getCareerHistory('id/1'), 'career/history/id%2F1'],
      [() => service.getTradeDetail('deal/1'), 'transactions/trades/deal%2F1'],
    ] as const) {
      const result = firstValueFrom<unknown>(request());
      httpMock.expectOne(`http://localhost:3000/${path}`).flush({ id: 'response' });
      expect(await result).toEqual({ id: 'response' });
    }
  });

  it('requests and caches expansion draft selections', async () => {
    const result = firstValueFrom(service.getExpansionDrafts());
    httpMock.expectOne('http://localhost:3000/draft/expansion').flush([]);
    expect(await result).toEqual([]);
    expect(await firstValueFrom(service.getExpansionDrafts())).toEqual([]);
    httpMock.expectNone('http://localhost:3000/draft/expansion');
  });

  it('retains a missing-career HTTP status for the dedicated not-found page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = firstValueFrom(service.getCareerPlayer('missing')).catch((error: unknown) => error);
    httpMock.expectOne('http://localhost:3000/career/player/missing').flush('Not found', { status: 404, statusText: 'Not Found' });
    expect(await result).toBeInstanceOf(ApiRequestError);
    expect(await result).toHaveProperty('status', 404);
  });

  it('requests seasons without team params when no team id is provided', async () => {
    const responsePromise = firstValueFrom(service.getSeasons());

    const request = httpMock.expectOne((req) =>
      req.url === 'http://localhost:3000/seasons/regular' &&
      req.params.keys().length === 0
    );
    request.flush([{ season: 2012, text: '2012-2013' }]);

    await expect(responsePromise).resolves.toEqual([{ season: 2012, text: '2012-2013' }]);
  });

  it('requests seasons with normalized team and startFrom query params', async () => {
    const responsePromise = firstValueFrom(service.getSeasons('regular', '29', 2015));

    const request = httpMock.expectOne((req) =>
      req.url === 'http://localhost:3000/seasons/regular' &&
      req.params.get('teamId') === '29' &&
      req.params.get('startFrom') === '2015'
    );
    expect(request.request.method).toBe('GET');
    request.flush([{ season: 2015, text: '2015-2016' }]);

    await expect(responsePromise).resolves.toEqual([{ season: 2015, text: '2015-2016' }]);
  });

  it('uses the season player endpoint and omits startFrom when season is provided', async () => {
    const responsePromise = firstValueFrom(
      service.getPlayerData({
        reportType: 'playoffs',
        season: 2024,
        teamId: '29',
        startFrom: 2015,
      })
    );

    const request = httpMock.expectOne((req) =>
      req.url === 'http://localhost:3000/players/season/playoffs/2024' &&
      req.params.get('teamId') === '29' &&
      !req.params.has('startFrom')
    );
    request.flush([]);

    await expect(responsePromise).resolves.toEqual([]);
  });

  it('omits the default team id from combined player requests', async () => {
    const responsePromise = firstValueFrom(service.getPlayerData({ teamId: '1' }));

    const request = httpMock.expectOne((req) =>
      req.url === 'http://localhost:3000/players/combined/regular' &&
      req.params.keys().length === 0
    );
    request.flush([]);

    await expect(responsePromise).resolves.toEqual([]);
  });

  it('uses the season goalie endpoint and omits startFrom when season is provided', async () => {
    const responsePromise = firstValueFrom(
      service.getGoalieData({
        reportType: 'playoffs',
        season: 2024,
        teamId: '29',
        startFrom: 2015,
      })
    );

    const request = httpMock.expectOne((req) =>
      req.url === 'http://localhost:3000/goalies/season/playoffs/2024' &&
      req.params.get('teamId') === '29' &&
      !req.params.has('startFrom')
    );
    request.flush([]);

    await expect(responsePromise).resolves.toEqual([]);
  });

  it('caches combined goalie results separately for each team', async () => {
    const url = 'http://localhost:3000/goalies/combined/both';
    const goalie = [{ id: 'goalie-1', name: 'Goalie Demo' }];
    const firstTeam = firstValueFrom(service.getGoalieData({ reportType: 'both', teamId: '29' }));
    httpMock.expectOne(`${url}?teamId=29`).flush(goalie);
    await expect(firstTeam).resolves.toEqual(goalie);

    const secondTeam = firstValueFrom(service.getGoalieData({ reportType: 'both', teamId: '30' }));
    httpMock.expectOne(`${url}?teamId=30`).flush([]);
    await expect(secondTeam).resolves.toEqual([]);

    const cachedFirstTeam = firstValueFrom(service.getGoalieData({ reportType: 'both', teamId: '29' }));
    const cachedSecondTeam = firstValueFrom(service.getGoalieData({ reportType: 'both', teamId: '30' }));
    httpMock.expectNone((req) => req.url === url);
    await expect(cachedFirstTeam).resolves.toEqual(goalie);
    await expect(cachedSecondTeam).resolves.toEqual([]);
  });

  it('shares one in-flight request between simultaneous subscribers', async () => {
    const firstResponse = firstValueFrom(service.getLeaderboardRegular());
    const secondResponse = firstValueFrom(service.getLeaderboardRegular());

    const requests = httpMock.match('http://localhost:3000/leaderboard/regular');
    expect(requests).toHaveLength(1);
    requests[0].flush([{ teamId: '1', teamName: 'Colorado Avalanche' }]);

    await expect(Promise.all([firstResponse, secondResponse])).resolves.toEqual([
      [{ teamId: '1', teamName: 'Colorado Avalanche' }],
      [{ teamId: '1', teamName: 'Colorado Avalanche' }],
    ]);
  });

  it('starts on subscription and keeps the normalized request alive after unsubscribe', async () => {
    const url = 'http://localhost:3000/players/season/regular/2024';
    const players = [{ id: 'player-1', name: 'Player Demo' }];
    const response = service.getPlayerData({ season: 2024, teamId: '1', startFrom: 2015 });
    httpMock.expectNone(url);

    const subscription = response.subscribe();
    const request = httpMock.expectOne(url);
    subscription.unsubscribe();
    expect(request.cancelled).toBe(false);

    const nextResponse = firstValueFrom(service.getPlayerData({ season: 2024 }));
    httpMock.expectNone(url);
    request.flush(players);
    await expect(nextResponse).resolves.toEqual(players);
  });

  it('requests and caches playoffs leaderboard data', async () => {
    const url = 'http://localhost:3000/leaderboard/playoffs';
    const leaderboard = [{ teamId: '1', teamName: 'Colorado Avalanche' }];
    const responsePromise = firstValueFrom(service.getLeaderboardPlayoffs());

    const request = httpMock.expectOne(url);
    expect(request.request.method).toBe('GET');
    request.flush(leaderboard);
    await expect(responsePromise).resolves.toEqual(leaderboard);

    const cachedResponse = firstValueFrom(service.getLeaderboardPlayoffs());
    httpMock.expectNone(url);
    await expect(cachedResponse).resolves.toEqual(leaderboard);
  });

  it('requests transactions leaderboard data from the transactions endpoint', async () => {
    const responsePromise = firstValueFrom(service.getLeaderboardTransactions());

    const request = httpMock.expectOne('http://localhost:3000/leaderboard/transactions');
    expect(request.request.method).toBe('GET');
    request.flush([{ teamId: '1', teamName: 'Colorado Avalanche', trades: 3 }]);

    await expect(responsePromise).resolves.toEqual([
      { teamId: '1', teamName: 'Colorado Avalanche', trades: 3 },
    ]);
  });

  it('requests category dashboard data for a season using its own season-specific cache key', async () => {
    const firstResponse = firstValueFrom(service.getCategoryDashboard(2024));
    const request = httpMock.expectOne((req) =>
      req.url === 'http://localhost:3000/leaderboard/categories' &&
      req.params.get('season') === '2024'
    );
    request.flush({ season: 2024, scope: 'regular' });
    await expect(firstResponse).resolves.toEqual({ season: 2024, scope: 'regular' });

    const secondResponse = firstValueFrom(service.getCategoryDashboard(2025));
    httpMock.expectOne((req) => req.params.get('season') === '2025')
      .flush({ season: 2025, scope: 'regular' });
    await expect(secondResponse).resolves.toEqual({ season: 2025, scope: 'regular' });

    const cachedResponse = firstValueFrom(service.getCategoryDashboard(2024));
    httpMock.expectNone((req) => req.url === 'http://localhost:3000/leaderboard/categories');
    await expect(cachedResponse).resolves.toEqual({ season: 2024, scope: 'regular' });
  });

  it('caches career highlights separately by skip and take', async () => {
    const type = 'most-teams-played';
    const url = `http://localhost:3000/career/highlights/${type}`;
    const pages = [[0, 10], [10, 10], [0, 5]].map(([skip, take]) => ({
      type, skip, take, total: 12, items: [],
    }));

    for (const page of pages) {
      const response = firstValueFrom(service.getCareerHighlights(type, page.skip, page.take));
      const request = httpMock.expectOne(`${url}?skip=${page.skip}&take=${page.take}`);
      expect(request.request.method).toBe('GET');
      request.flush(page);
      await expect(response).resolves.toEqual(page);
    }

    for (const page of pages) {
      const cachedResponse = firstValueFrom(service.getCareerHighlights(type, page.skip, page.take));
      httpMock.expectNone((req) => req.url === url);
      await expect(cachedResponse).resolves.toEqual(page);
    }
  });

  it('caches career highlights full career highlight lists by type', async () => {
    const firstResponse = firstValueFrom(
      service.getCareerHighlights('same-team-seasons-played', 0, 'all')
    );

    const request = httpMock.expectOne((req) =>
      req.url === 'http://localhost:3000/career/highlights/same-team-seasons-played' &&
      req.params.get('skip') === '0' &&
      req.params.get('take') === 'all'
    );
    request.flush({
      type: 'same-team-seasons-played',
      skip: 0,
      take: 0,
      total: 0,
      items: [],
    });

    await expect(firstResponse).resolves.toEqual({
      type: 'same-team-seasons-played',
      skip: 0,
      take: 0,
      total: 0,
      items: [],
    });

    await expect(
      firstValueFrom(service.getCareerHighlights('same-team-seasons-played', 0, 'all'))
    ).resolves.toEqual({
      type: 'same-team-seasons-played',
      skip: 0,
      take: 0,
      total: 0,
      items: [],
    });
    httpMock.expectNone('http://localhost:3000/career/highlights/same-team-seasons-played');
  });

  it('requests opening draft groups from the original draft endpoint', async () => {
    const responsePromise = firstValueFrom(service.getOpeningDrafts());

    const request = httpMock.expectOne('http://localhost:3000/draft/original');
    expect(request.request.method).toBe('GET');
    request.flush([
      {
        team: { id: '1', name: 'Colorado Avalanche' },
        picks: [],
      },
    ]);

    await expect(responsePromise).resolves.toEqual([
      {
        team: { id: '1', name: 'Colorado Avalanche' },
        picks: [],
      },
    ]);
  });

  it('caches entry draft groups without issuing a second http call', async () => {
    const firstResponse = firstValueFrom(service.getEntryDrafts());

    const request = httpMock.expectOne('http://localhost:3000/draft/entry');
    request.flush([
      {
        team: { id: '1', name: 'Colorado Avalanche' },
        summary: {
          highestPick: null,
          averageDraftPosition: null,
          amounts: {
            total: 0,
            ownPicks: 0,
            tradedPicks: 0,
            playersPerDraftAverage: 0,
            playedInLeague: 0,
            playedInLeaguePercent: 0,
            playedForDraftingTeam: 0,
            playedForDraftingTeamPercent: 0,
          },
          rounds: {
            first: 0,
            second: 0,
            third: 0,
            fourth: 0,
            fifth: 0,
          },
        },
        seasons: [],
      },
    ]);

    await expect(firstResponse).resolves.toEqual([
      {
        team: { id: '1', name: 'Colorado Avalanche' },
        summary: {
          highestPick: null,
          averageDraftPosition: null,
          amounts: {
            total: 0,
            ownPicks: 0,
            tradedPicks: 0,
            playersPerDraftAverage: 0,
            playedInLeague: 0,
            playedInLeaguePercent: 0,
            playedForDraftingTeam: 0,
            playedForDraftingTeamPercent: 0,
          },
          rounds: {
            first: 0,
            second: 0,
            third: 0,
            fourth: 0,
            fifth: 0,
          },
        },
        seasons: [],
      },
    ]);

    await expect(firstValueFrom(service.getEntryDrafts())).resolves.toEqual([
      {
        team: { id: '1', name: 'Colorado Avalanche' },
        summary: {
          highestPick: null,
          averageDraftPosition: null,
          amounts: {
            total: 0,
            ownPicks: 0,
            tradedPicks: 0,
            playersPerDraftAverage: 0,
            playedInLeague: 0,
            playedInLeaguePercent: 0,
            playedForDraftingTeam: 0,
            playedForDraftingTeamPercent: 0,
          },
          rounds: {
            first: 0,
            second: 0,
            third: 0,
            fourth: 0,
            fifth: 0,
          },
        },
        seasons: [],
      },
    ]);
    httpMock.expectNone('http://localhost:3000/draft/entry');
  });

  it('returns a typed HTTP error and allows the same request to recover', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const responsePromise = firstValueFrom(service.getLastModified());

    const request = httpMock.expectOne('http://localhost:3000/last-modified');
    request.flush('failure', { status: 500, statusText: 'Server Error' });

    await expect(responsePromise).rejects.toEqual(
      new ApiRequestError(500)
    );
    expect(console.error).toHaveBeenCalledWith(
      'API Error:',
      expect.any(HttpErrorResponse)
    );

    const retry = firstValueFrom(service.getLastModified());
    const response = { lastModified: '2026-12-11T00:00:00.000Z' };
    httpMock.expectOne('http://localhost:3000/last-modified').flush(response);
    await expect(retry).resolves.toEqual(response);
  });
});
