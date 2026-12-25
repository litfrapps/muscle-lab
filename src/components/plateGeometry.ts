import type { WeightUnit } from '@/domain/types';
import { platePalette } from '@/theme/tokens';

export interface PlateColorSpec {
  bg: string;
  border: string;
  ink: string;
  grip: string;
}

export interface PlateVisualSpec {
  weight: number;
  label: string;
  color: PlateColorSpec;
  heightRatio: number;
  baseWidth: number;
  rackHeight: number;
}

export interface LoadedPlate {
  id: string;
  weight: number;
}

export interface PositionedPlate {
  id: string;
  index: number;
  weight: number;
  spec: PlateVisualSpec;
  width: number;
  height: number;
  rightX: number;
  leftX: number;
  topY: number;
}

export function getPlateVisualSpec(
  weight: number,
  unit: WeightUnit
): PlateVisualSpec {
  if (unit === 'kg') {
    switch (weight) {
      case 25:
        return {
          weight,
          label: '25',
          color: platePalette.red,
          heightRatio: 1,
          baseWidth: 18,
          rackHeight: 108,
        };
      case 20:
        return {
          weight,
          label: '20',
          color: platePalette.blue,
          heightRatio: 1,
          baseWidth: 16,
          rackHeight: 108,
        };
      case 15:
        return {
          weight,
          label: '15',
          color: platePalette.yellow,
          heightRatio: 0.86,
          baseWidth: 15,
          rackHeight: 96,
        };
      case 10:
        return {
          weight,
          label: '10',
          color: platePalette.green,
          heightRatio: 0.74,
          baseWidth: 13.5,
          rackHeight: 84,
        };
      case 5:
        return {
          weight,
          label: '5',
          color: platePalette.white,
          heightRatio: 0.6,
          baseWidth: 11.5,
          rackHeight: 72,
        };
      case 2.5:
        return {
          weight,
          label: '2.5',
          color: platePalette.dark,
          heightRatio: 0.5,
          baseWidth: 10.5,
          rackHeight: 62,
        };
      default:
        return {
          weight,
          label: String(weight),
          color: platePalette.chrome,
          heightRatio: 0.42,
          baseWidth: 9.5,
          rackHeight: 54,
        };
    }
  }

  switch (weight) {
    case 45:
      return {
        weight,
        label: '45',
        color: platePalette.red,
        heightRatio: 1,
        baseWidth: 18,
        rackHeight: 108,
      };
    case 35:
      return {
        weight,
        label: '35',
        color: platePalette.blue,
        heightRatio: 0.92,
        baseWidth: 16,
        rackHeight: 98,
      };
    case 25:
      return {
        weight,
        label: '25',
        color: platePalette.yellow,
        heightRatio: 0.82,
        baseWidth: 15,
        rackHeight: 88,
      };
    case 10:
      return {
        weight,
        label: '10',
        color: platePalette.green,
        heightRatio: 0.68,
        baseWidth: 13,
        rackHeight: 76,
      };
    case 5:
      return {
        weight,
        label: '5',
        color: platePalette.white,
        heightRatio: 0.56,
        baseWidth: 11.5,
        rackHeight: 64,
      };
    default:
      return {
        weight,
        label: String(weight),
        color: platePalette.dark,
        heightRatio: 0.46,
        baseWidth: 10.5,
        rackHeight: 56,
      };
  }
}

export function formatWeightNum(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

export function computeBarbellGeometry(
  stageWidth: number,
  stageHeight: number,
  barWeight: number,
  unit: WeightUnit,
  visibleStack: readonly LoadedPlate[]
) {
  const width = Math.max(240, stageWidth);
  const height = Math.max(150, stageHeight);
  const cx = width / 2;
  const cy = height / 2;
  const shaftWidth = Math.round(width * 0.28);
  const collarWidth = 8;
  const outerMargin = 8;
  const sleeveLength = Math.max(
    70,
    Math.floor((width - shaftWidth) / 2 - collarWidth - outerMargin)
  );
  const leftCollarX = cx - shaftWidth / 2 - collarWidth;
  const rightCollarX = cx + shaftWidth / 2;
  const leftSleeveStart = leftCollarX - sleeveLength;
  const rightSleeveStart = rightCollarX + collarWidth;

  const shaftStub = barWeight > 0 ? 22 : 10;
  const focusLeft = rightCollarX - shaftStub;
  const focusRight = rightSleeveStart + sleeveLength + 4;
  const focusW = focusRight - focusLeft;
  const focusCenterX = (focusLeft + focusRight) / 2;

  const zoomScale = Math.max(1.35, Math.min(1.92, (width - 14) / focusW));
  const zoomTx = -(focusCenterX - cx) * zoomScale;

  const maxCloseUpPlateHeight = Math.min(164, Math.max(112, height - 34));
  const fullMaxPlateHeight = maxCloseUpPlateHeight / zoomScale;

  const clipWidth = 5;
  const clipGap = 2.5;
  const usableSleeve = Math.max(46, sleeveLength - clipWidth - clipGap - 6);
  const baseGap = 2.2;

  const specs = visibleStack.map((item) => ({
    id: item.id,
    spec: getPlateVisualSpec(item.weight, unit),
  }));
  const rawStackW = specs.reduce(
    (sum, entry, i) => sum + entry.spec.baseWidth + (i > 0 ? baseGap : 0),
    0
  );
  const fitScale = rawStackW > usableSleeve ? usableSleeve / rawStackW : 1;
  const gap = Math.max(1.2, baseGap * fitScale);

  const positioned: PositionedPlate[] = [];
  let rx = rightSleeveStart + 2;
  let lx = leftCollarX - 2;

  specs.forEach(({ id, spec }, index) => {
    const pw = Math.max(5.5, spec.baseWidth * fitScale);
    const ph = Math.max(26, fullMaxPlateHeight * spec.heightRatio);
    lx -= pw;
    positioned.push({
      id,
      index,
      weight: spec.weight,
      spec,
      width: pw,
      height: ph,
      rightX: rx,
      leftX: lx,
      topY: cy - ph / 2,
    });
    rx += pw + gap;
    lx -= gap;
  });

  const rightClipX =
    positioned.length > 0 ? rx + 1.5 : rightSleeveStart + 4;
  const leftClipX =
    positioned.length > 0 ? lx - clipWidth + gap - 1.5 : leftCollarX - 9;

  const dropCueLeft = Math.min(
    rightSleeveStart + sleeveLength - 32,
    positioned.length > 0 ? rightClipX + clipWidth + 6 : rightSleeveStart + 10
  );
  const dropCueWidth = Math.max(
    0,
    rightSleeveStart + sleeveLength - dropCueLeft - 2
  );

  return {
    width,
    height,
    cx,
    cy,
    shaftWidth,
    collarWidth,
    sleeveLength,
    leftCollarX,
    rightCollarX,
    leftSleeveStart,
    rightSleeveStart,
    zoomScale,
    zoomTx,
    positioned,
    clipWidth,
    rightClipX,
    leftClipX,
    dropCueLeft,
    dropCueWidth,
  };
}
