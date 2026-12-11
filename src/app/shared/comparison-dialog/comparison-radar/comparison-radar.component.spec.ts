import { render } from '@testing-library/angular';
import { Chart } from 'chart.js';
import type { Goalie, Player } from '@services/api.service';
import { polyfillJsdom, slicedGoalies, slicedPlayers } from '@testing/behavior-test-utils';
import { TranslateTestingModule } from '@testing/translate-testing';
import { ComparisonRadarComponent } from './comparison-radar.component';

const basicGoalie: Goalie = {
  ...slicedGoalies[0],
  scores: { wins: 10, saves: 20, shutouts: 30 },
};
const extendedGoalie: Goalie = {
  ...slicedGoalies[1],
  scores: { wins: 50, saves: 60, shutouts: 70, gaa: 80, savePercent: 90 },
};

describe('Comparison radar rendering', () => {
  beforeEach(() => polyfillJsdom());

  it('uses overall skater scores in the displayed metric order', async () => {
    const [playerA, playerB] = slicedPlayers as unknown as Player[];
    const { container } = await render(ComparisonRadarComponent, {
      imports: [TranslateTestingModule],
      inputs: { context: 'player', playerA, playerB },
    });
    const data = Chart.getChart(container.querySelector('canvas')!)?.data;
    const metrics = [
      'goals', 'assists', 'points', 'plusMinus', 'penalties',
      'shots', 'ppp', 'shp', 'hits', 'blocks',
    ];
    expect(data?.labels).toEqual(metrics.map((metric) => `tableColumn.${metric}`));
    expect(data?.datasets.map(({ label, data }) => ({ label, data }))).toEqual(
      [playerA, playerB].map((player) => ({
        label: player.name,
        data: metrics.map((metric) => player.scores![metric]),
      })),
    );
  });

  it.each([
    {
      description: 'basic metrics when the first goalie has basic scores',
      playerA: basicGoalie,
      playerB: extendedGoalie,
      labels: ['wins', 'saves', 'shutouts'],
      scores: [[10, 20, 30], [50, 60, 70]],
    },
    {
      description: 'extended metrics when the first goalie has extended scores',
      playerA: extendedGoalie,
      playerB: basicGoalie,
      labels: ['wins', 'saves', 'shutouts', 'gaa', 'savePercent'],
      scores: [[50, 60, 70, 80, 90], [10, 20, 30, undefined, undefined]],
    },
    {
      description: 'no datasets when the second goalie has no scores',
      playerA: basicGoalie,
      playerB: { ...extendedGoalie, scores: undefined },
      labels: [],
      scores: [],
    },
  ])('renders $description', async ({ playerA, playerB, labels, scores }) => {
    const { container } = await render(ComparisonRadarComponent, {
      imports: [TranslateTestingModule],
      inputs: { context: 'goalie', playerA, playerB },
    });
    const data = Chart.getChart(container.querySelector('canvas')!)?.data;
    expect(data?.labels).toEqual(labels.map((label) => `tableColumn.${label}`));
    expect(data?.datasets.map((dataset) => dataset.data)).toEqual(scores);
  });
});
