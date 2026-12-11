import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DirectStatsRouteComponent } from '../direct-stats-route/direct-stats-route.component';
import { DashboardStatsComponent } from '../dashboard-stats/dashboard-stats.component';

@Component({
  selector: 'app-goalie-route',
  imports: [DirectStatsRouteComponent, DashboardStatsComponent],
  template: `
    <app-direct-stats-route kind="Goalie">
      <app-dashboard-stats context="goalie" />
    </app-direct-stats-route>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `:host { display: block; height: 100%; }`,
})
export class GoalieRouteComponent {}
