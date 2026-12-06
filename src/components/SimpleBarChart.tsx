import { cn } from '../lib/utils';

export interface ChartPoint {
  label: string;
  value: number;
  hint?: string;
}

/**
 * A small, dependency-free bar chart used for the attendance overview.
 * `value` is a percentage (0–100) so every chart shares the same scale.
 */
export default function SimpleBarChart({
  data,
  emptyMessage = 'No attendance data yet.',
  className,
}: {
  data: ChartPoint[];
  emptyMessage?: string;
  className?: string;
}) {
  const hasData = data.length > 0;

  return (
    <div className={cn('w-full', className)}>
      <div className="relative h-44 w-full">
        <div className="absolute inset-0 flex flex-col justify-between">
          {[100, 75, 50, 25, 0].map((tick) => (
            <div key={tick} className="flex items-center gap-2">
              <span className="w-8 shrink-0 text-right text-[10px] text-slate-400">{tick}%</span>
              <div className="h-px flex-1 bg-slate-100" />
            </div>
          ))}
        </div>

        <div className="absolute inset-0 flex items-end gap-2 pl-10">
          {hasData ? (
            data.map((point, index) => (
              <div
                key={`${point.label}-${index}`}
                className="group relative flex h-full flex-1 flex-col items-center justify-end gap-1"
                title={point.hint ?? `${point.label}: ${point.value}%`}
              >
                <span className="text-[10px] font-medium text-slate-500 opacity-0 transition-opacity group-hover:opacity-100 sm:opacity-100">
                  {point.value}%
                </span>
                <div
                  className="w-full max-w-10 rounded-t-md bg-navy-600 transition-colors group-hover:bg-navy-800"
                  style={{ height: `${Math.max(point.value > 0 ? 3 : 0, Math.min(100, point.value))}%` }}
                />
              </div>
            ))
          ) : (
            <p className="mx-auto self-center text-xs text-slate-400">{emptyMessage}</p>
          )}
        </div>
      </div>

      <div className="mt-2 flex gap-2 pl-10">
        {data.map((point, index) => (
          <span key={`${point.label}-label-${index}`} className="flex-1 truncate text-center text-[10px] text-slate-500">
            {point.label}
          </span>
        ))}
      </div>
    </div>
  );
}
