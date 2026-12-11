import { DOCUMENT } from '@angular/common';
import { Component, OnInit, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { BaseChartDirective, provideCharts, withDefaultRegisterables } from 'ng2-charts';
import type { ChartConfiguration, TooltipItem } from 'chart.js';
import { TranslateService } from '@ngx-translate/core';
import { TRANSLATE_IMPORTS } from '@shared/translate/translate-imports';
import type { Player, Goalie } from '@services/api.service';
import { StatsContext } from '@shared/types/context.types';
import {
  getChartSeriesColors,
  resolveThemedCssColorVar,
} from '@shared/utils/chart-theme.utils';
import {
  buildRadarChartData,
  getGoalieRadarMetrics,
  RadarChartData,
  SKATER_RADAR_METRICS,
} from '@shared/utils/radar-chart.utils';

@Component({
  selector: 'app-comparison-radar',
  imports: [BaseChartDirective, ...TRANSLATE_IMPORTS],
  templateUrl: './comparison-radar.component.html',
  styleUrl: './comparison-radar.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [provideCharts(withDefaultRegisterables())],
})
export class ComparisonRadarComponent implements OnInit {
  private document = inject(DOCUMENT);
  private translateService = inject(TranslateService);

  readonly context = input.required<StatsContext>();
  readonly playerA = input.required<Player | Goalie>();
  readonly playerB = input.required<Player | Goalie>();

  radarChartData: RadarChartData = { labels: [], datasets: [] };
  radarChartOptions: ChartConfiguration<'radar'>['options'] = {};

  ngOnInit(): void {
    this.buildRadarChartOptions();
    this.buildRadarData();
  }

  private buildRadarChartOptions(): void {
    const textColor = resolveThemedCssColorVar(this.document, '--mat-sys-on-surface', '#1f1f1f');
    const gridColor = resolveThemedCssColorVar(
      this.document,
      '--mat-sys-outline-variant',
      'rgba(0,0,0,0.2)',
    );
    const tooltipBg = resolveThemedCssColorVar(
      this.document,
      '--mat-sys-surface-container-high',
      'rgba(0,0,0,0.8)',
      'backgroundColor',
    );

    this.radarChartOptions = {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          min: 0,
          max: 100,
          ticks: {
            stepSize: 20,
            color: textColor,
            callback: (value) => `${value}`,
            backdropColor: 'transparent',
            font: { size: 11 },
          },
          grid: {
            color: gridColor,
          },
          angleLines: {
            color: gridColor,
          },
          pointLabels: {
            color: textColor,
            font: { size: 12 },
          },
        },
      },
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: textColor,
          },
        },
        tooltip: {
          callbacks: {
            label: (context: TooltipItem<'radar'>) => {
              const label = context.dataset.label || '';
              const value = context.parsed.r;
              return `${label}: ${value}/100`;
            },
          },
          titleColor: textColor,
          bodyColor: textColor,
          footerColor: textColor,
          backgroundColor: tooltipBg,
          borderColor: gridColor,
          borderWidth: 1,
        },
      },
    };
  }

  private buildRadarData(): void {
    const playerA = this.playerA();
    const playerB = this.playerB();
    const scoresA = playerA.scores;
    const scoresB = playerB.scores;
    if (!scoresA || !scoresB) return;

    const metrics = this.context() === 'goalie' ? getGoalieRadarMetrics(scoresA) : SKATER_RADAR_METRICS;
    this.radarChartData = buildRadarChartData(metrics, [
      { name: playerA.name, scores: scoresA, colors: getChartSeriesColors(this.document, 0) },
      { name: playerB.name, scores: scoresB, colors: getChartSeriesColors(this.document, 1) },
    ], this.translateService);
  }
}
