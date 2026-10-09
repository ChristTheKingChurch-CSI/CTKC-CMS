type Props = {
  className?: string
}

export function ChurchLogo({ className = '' }: Props) {
  return (
    <img
      className={`church-logo ${className}`.trim()}
      src="/church-new-logo.webp"
      alt="Christ the King Church logo"
    />
  )
}