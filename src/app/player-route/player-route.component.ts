import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DirectStatsRouteComponent } from '../direct-stats-route/direct-stats-route.component';
import { PlayerStatsComponent } from '../player-stats/player-stats.component';

@Component({
  selector: 'app-player-route',
  imports: [DirectStatsRouteComponent, PlayerStatsComponent],
  template: `
    <app-direct-stats-route kind="Player">
      <app-player-stats />
    </app-direct-stats-route>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `:host { display: block; height: 100%; }`,
})
export class PlayerRouteComponent {}
