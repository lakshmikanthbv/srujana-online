import React from 'react'

interface GridProps {
  children: React.ReactNode
  cols?: {
    default?: number
    sm?: number
    md?: number
    lg?: number
    xl?: number
  }
  gap?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

const Grid: React.FC<GridProps> = ({
  children,
  cols = { default: 1, md: 2, lg: 3 },
  gap = 'md',
  className = '',
}) => {
  const gapClasses = {
    sm: 'gap-2',
    md: 'gap-4',
    lg: 'gap-6',
    xl: 'gap-8',
  }

  const getColClasses = () => {
    let classes = 'grid'

    if (cols.default) classes += ` grid-cols-${cols.default}`
    if (cols.sm) classes += ` sm:grid-cols-${cols.sm}`
    if (cols.md) classes += ` md:grid-cols-${cols.md}`
    if (cols.lg) classes += ` lg:grid-cols-${cols.lg}`
    if (cols.xl) classes += ` xl:grid-cols-${cols.xl}`

    return classes
  }

  return (
    <div className={`${getColClasses()} ${gapClasses[gap]} ${className}`}>
      {children}
    </div>
  )
}

export default Grid
