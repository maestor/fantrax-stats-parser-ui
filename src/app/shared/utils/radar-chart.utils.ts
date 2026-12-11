import type { GoalieScoresSeason, PlayerScores } from '@services/api.service';
import type { TranslateService } from '@ngx-translate/core';
import type { ChartData } from 'chart.js';
import type { ChartSeriesColors } from './chart-theme.utils';

export const SKATER_RADAR_METRICS = [
  'goals', 'assists', 'points', 'plusMinus', 'penalties',
  'shots', 'ppp', 'shp', 'hits', 'blocks',
] as const satisfies readonly (keyof PlayerScores)[];

const BASIC_GOALIE_RADAR_METRICS = ['wins', 'saves', 'shutouts'] as const;
const EXTENDED_GOALIE_RADAR_METRICS = [
  ...BASIC_GOALIE_RADAR_METRICS, 'gaa', 'savePercent',
] as const satisfies readonly (keyof GoalieScoresSeason)[];

type RadarMetric = typeof SKATER_RADAR_METRICS[number] | typeof EXTENDED_GOALIE_RADAR_METRICS[number];
type RadarScores = Partial<Record<RadarMetric, number>>;

export type RadarChartData = ChartData<'radar', (number | undefined)[]>;

export function getGoalieRadarMetrics(scores: RadarScores): readonly RadarMetric[] {
  return 'gaa' in scores ? EXTENDED_GOALIE_RADAR_METRICS : BASIC_GOALIE_RADAR_METRICS;
}

export function buildRadarChartData(
  metrics: readonly RadarMetric[],
  series: readonly { name: string; scores: RadarScores; colors: ChartSeriesColors }[],
  translate: TranslateService,
): RadarChartData {
  return {
    labels: metrics.map((key) => translate.instant(`tableColumn.${key}`)),
    datasets: series.map(({ name, scores, colors }) => ({
      label: name,
      data: metrics.map((key) => scores[key]),
      fill: true,
      backgroundColor: colors.fillColor,
      borderColor: colors.lineColor,
      pointBackgroundColor: colors.pointBackgroundColor,
      pointBorderColor: colors.pointBorderColor,
      pointHoverBackgroundColor: colors.pointHoverBackgroundColor,
      pointHoverBorderColor: colors.pointHoverBorderColor,
      pointRadius: 4,
      pointHoverRadius: 6,
    })),
  };
}
