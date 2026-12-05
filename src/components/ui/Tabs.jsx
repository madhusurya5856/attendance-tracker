import React from 'react'
import { cn } from '../../lib/utils'

export function Tabs({ defaultValue, onChange, children, className = '', variant = 'default' }) {
  const [activeTab, setActiveTab] = React.useState(defaultValue)

  const handleChange = (value) => {
    setActiveTab(value)
    onChange?.(value)
  }

  const tabs = React.Children.toArray(children).filter(child => child.type === TabList)
  const panels = React.Children.toArray(children).filter(child => child.type === TabPanel)

  return (
    <div className={className}>
      {tabs.map(tab => React.cloneElement(tab, { activeTab, onChange: handleChange }))}
      {panels.map(panel => React.cloneElement(panel, { activeTab }))}
    </div>
  )
}

export function TabList({ children, activeTab, onChange, className = '', variant = 'default' }) {
  const tabs = React.Children.toArray(children).filter(child => child.type === TabTrigger)

  return (
    <div className={cn('flex gap-1 p-1 rounded-xl', variant === 'default' ? 'bg-dark-100 dark:bg-dark-800' : '', className)} role="tablist">
      {tabs.map((tab, index) =>
        React.cloneElement(tab, {
          isActive: tab.props.value === activeTab,
          onClick: () => onChange(tab.props.value),
          key: tab.props.value || index
        })
      )}
    </div>
  )
}

export function TabTrigger({ children, value, isActive, onClick, className = '', disabled = false }) {
  return (
    <button
      role="tab"
      aria-selected={isActive}
      aria-controls={`panel-${value}`}
      id={`tab-${value}`}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'tab',
        isActive ? 'tab-active' : 'tab-inactive',
        disabled && 'opacity-50 cursor-not-allowed',
        className
      )}
    >
      {children}
    </button>
  )
}

export function TabPanel({ children, value, activeTab, className = '' }) {
  if (value !== activeTab) return null

  return (
    <div
      role="tabpanel"
      id={`panel-${value}`}
      aria-labelledby={`tab-${value}`}
      className={cn('animate-fade-in', className)}
    >
      {children}
    </div>
  )
}