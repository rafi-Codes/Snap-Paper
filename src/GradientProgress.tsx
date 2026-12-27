type GradientProgressProps = {
  label: string
  value: number
}

export default function GradientProgress({ label, value }: GradientProgressProps) {
  const percent = Math.min(100, Math.max(0, Math.round(value)))

  return (
    <div className="gradient-progress">
      <div
        className="gradient-progress-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span className="gradient-progress-fill" style={{ width: `${percent}%` }}>
          <span className="gradient-progress-shimmer" />
        </span>
      </div>
      <span className="gradient-progress-value" aria-hidden="true">{percent}%</span>
    </div>
  )
}
