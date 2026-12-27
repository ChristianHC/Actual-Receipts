import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import {
  CartesianGrid,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { useRechartsAnimation } from '#components/reports/chart-theme';
import { Container } from '#components/reports/Container';
import { useDateFormat } from '#hooks/useDateFormat';
import { useFormat } from '#hooks/useFormat';
import { useLocale } from '#hooks/useLocale';
import { usePrivacyMode } from '#hooks/usePrivacyMode';

import type { PricePoint } from './itemInsights';
import { ReceiptAmount } from './ReceiptAmount';

type GraphPoint = PricePoint & { time: number };

type PriceTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload: GraphPoint }>;
  currency: string | null;
};

function PriceTooltip({ active, payload, currency }: PriceTooltipProps) {
  const locale = useLocale();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  if (!active || !payload?.length) {
    return null;
  }

  const { date, price, store } = payload[0].payload;
  return (
    <View
      style={{
        gap: 4,
        padding: 10,
        borderRadius: 4,
        border: `1px solid ${theme.tableBorder}`,
        backgroundColor: theme.menuBackground,
        color: theme.menuItemText,
      }}
    >
      <strong>
        <ReceiptAmount amount={price} currency={currency} />
      </strong>
      <span>{store}</span>
      <span>{monthUtils.format(date, dateFormat, locale)}</span>
    </View>
  );
}

type PriceHistoryGraphProps = {
  points: PricePoint[];
  currency: string | null;
};

export function PriceHistoryGraph({
  points,
  currency,
}: PriceHistoryGraphProps) {
  const format = useFormat();
  const locale = useLocale();
  const privacyMode = usePrivacyMode();
  const animationProps = useRechartsAnimation();

  const data = points.map((point): GraphPoint => ({
    ...point,
    time: monthUtils.parseDate(point.date).getTime(),
  }));
  const prices = points.map(({ price }) => price);
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  // Leaves some room, also when the price never changed
  const padding = Math.max(highest * 0.05, (highest - lowest) * 0.2);
  const axisStyle = { fill: theme.reportsLabel, fontSize: 12 };

  return (
    <Container style={{ height: 180 }}>
      {(width, height) => (
        <LineChart
          width={width}
          height={height}
          data={data}
          margin={{ top: 10, right: 15, bottom: 0, left: 0 }}
        >
          <CartesianGrid
            vertical={false}
            stroke={theme.tableBorder}
            strokeOpacity={0.6}
          />
          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tick={axisStyle}
            tickLine={false}
            axisLine={{ stroke: theme.tableBorder }}
            minTickGap={40}
            tickFormatter={(time: number) =>
              monthUtils.format(new Date(time), 'MMM yy', locale)
            }
          />
          <YAxis
            width={60}
            domain={[Math.max(0, lowest - padding), highest + padding]}
            tick={axisStyle}
            tickCount={4}
            tickLine={false}
            axisLine={false}
            tickFormatter={(price: number) =>
              privacyMode ? '•••' : format(Math.round(price), 'financial')
            }
          />
          <Tooltip
            content={<PriceTooltip currency={currency} />}
            isAnimationActive={false}
          />
          <Line
            dataKey="price"
            type="linear"
            stroke={theme.reportsChartFill}
            strokeWidth={2}
            dot={{ r: 4, fill: theme.reportsChartFill, strokeWidth: 0 }}
            activeDot={{ r: 6, fill: theme.reportsChartFill }}
            {...animationProps}
          />
        </LineChart>
      )}
    </Container>
  );
}
