import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, switchMap } from 'rxjs';
import { ApiService, type ApiParams, type Goalie, type Player } from '@services/api.service';
import { FilterService } from '@services/filter.service';
import { TeamService } from '@services/team.service';
import {
  PlayerCardComponent,
  type PlayerCardDialogData,
  type PlayerCardTab,
} from '@shared/player-card/player-card.component';
import { matchesSlug } from '@shared/utils/slug.utils';

@Component({
  selector: 'app-direct-stats-route',
  template: `
    <ng-content />
    @if (error) {
      <div class="error-overlay">
        <div class="error-message">
          <h2>{{ error }}</h2>
          <button (click)="navigateToStats()">Go to {{ kind() }} Stats</button>
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `
    :host {
      display: contents;
    }
    .error-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.7);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .error-message {
      background: var(--mat-app-surface, #fff);
      padding: 2rem;
      border-radius: 8px;
      text-align: center;
    }
    .error-message h2 {
      margin: 0 0 1rem;
      color: var(--mat-app-on-surface, #000);
    }
    .error-message button {
      padding: 0.5rem 1rem;
      border: none;
      border-radius: 4px;
      background: var(--mat-app-primary, #3f51b5);
      color: var(--mat-app-on-primary, #fff);
      cursor: pointer;
    }
  `,
})
export class DirectStatsRouteComponent implements OnInit {
  readonly kind = input.required<'Player' | 'Goalie'>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly apiService = inject(ApiService);
  private readonly teamService = inject(TeamService);
  private readonly filterService = inject(FilterService);

  protected error: string | null = null;

  ngOnInit() {
    const { paramMap, queryParamMap } = this.route.snapshot;
    const isGoalie = this.kind() === 'Goalie';
    const teamSlug = paramMap.get('teamSlug');
    const nameSlug = paramMap.get(isGoalie ? 'goalieSlug' : 'playerSlug');
    const tab = queryParamMap.get('tab') as PlayerCardTab | null;
    const seasonParam = paramMap.get('season');
    const season = seasonParam ? parseInt(seasonParam, 10) : undefined;

    if (!teamSlug || !nameSlug) {
      this.error = 'Invalid URL';
      return;
    }

    this.apiService.getTeams().pipe(
      switchMap((teams) => {
        const team = teams.find((team) => team.id === teamSlug)
          ?? teams.find((team) => matchesSlug(team.name, teamSlug));
        if (!team) {
          this.error = `Team "${teamSlug}" not found`;
          return EMPTY;
        }

        this.teamService.setTeamId(team.id);
        if (season) {
          if (isGoalie) {
            this.filterService.updateGoalieFilters({ season });
          } else {
            this.filterService.updatePlayerFilters({ season });
          }
        }

        const params: ApiParams = { reportType: 'regular', teamId: team.id, season };
        return isGoalie ? this.apiService.getGoalieData(params) : this.apiService.getPlayerData(params);
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe((players: (Player | Goalie)[]) => {
      const currentIndex = players.findIndex((player) => matchesSlug(player.name, nameSlug));
      if (currentIndex === -1) {
        this.error = `${this.kind()} "${nameSlug}" not found`;
        return;
      }

      this.openPlayerCard({
        player: players[currentIndex],
        initialTab: tab ?? undefined,
        navigationContext: { allPlayers: players, currentIndex },
      });
    });
  }

  private openPlayerCard(data: PlayerCardDialogData) {
    const dialogRef = this.dialog.open(PlayerCardComponent, {
      data,
      maxWidth: '95vw',
      width: 'auto',
      panelClass: 'player-card-dialog',
    });

    dialogRef.afterClosed().subscribe((reason) => {
      if (reason !== 'career') this.navigateToStats();
    });
  }

  protected navigateToStats() {
    this.router.navigate([this.kind() === 'Goalie' ? '/goalie-stats' : '/player-stats']);
  }
}
