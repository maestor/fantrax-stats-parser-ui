import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DirectStatsRouteComponent } from '../direct-stats-route/direct-stats-route.component';
import { GoalieStatsComponent } from '../goalie-stats/goalie-stats.component';

@Component({
  selector: 'app-goalie-route',
  imports: [DirectStatsRouteComponent, GoalieStatsComponent],
  template: `
    <app-direct-stats-route kind="Goalie">
      <app-goalie-stats />
    </app-direct-stats-route>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `:host { display: block; height: 100%; }`,
})
export class GoalieRouteComponent {}
