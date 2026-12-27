import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import {
  SvgCheveronDown,
  SvgCheveronRight,
} from '@actual-app/components/icons/v1';
import { theme } from '@actual-app/components/theme';

import { Field, Row } from '#components/table';

export const CHEVRON_WIDTH = 32;
export const NARROW_ROW_HEIGHT = 56;

type ExpandableRowProps = {
  label: string;
  isExpanded: boolean;
  height?: number;
  /** Sets the header of a group apart from the rows in it */
  isGroup?: boolean;
  onToggle: () => void;
  children: ReactNode;
};

export function ExpandableRow({
  label,
  isExpanded,
  height,
  isGroup,
  onToggle,
  children,
}: ExpandableRowProps) {
  const { t } = useTranslation();
  const Chevron = isExpanded ? SvgCheveronDown : SvgCheveronRight;

  return (
    <Row
      height={height}
      style={{
        cursor: 'pointer',
        color: theme.tableText,
        backgroundColor: isGroup
          ? theme.tableRowHeaderBackground
          : theme.tableBackground,
        ...(isGroup && { fontWeight: 600 }),
        ':hover': { backgroundColor: theme.tableRowBackgroundHover },
      }}
      onClick={onToggle}
    >
      <Field
        width={CHEVRON_WIDTH}
        truncate={false}
        contentStyle={{ padding: 0, alignItems: 'center' }}
      >
        <Button
          variant="bare"
          aria-label={
            isExpanded
              ? t('Collapse {{name}}', { name: label })
              : t('Expand {{name}}', { name: label })
          }
          aria-expanded={isExpanded}
          onPress={onToggle}
        >
          <Chevron width={14} height={14} />
        </Button>
      </Field>
      {children}
    </Row>
  );
}
