import type { ThemeConfig } from 'antd'

/**
 * Sanctuary Grace – light church admin theme.
 * Primary:   #1e2238 (Deep Sanctuary Navy)
 * Secondary: #c59b27 (Sacred Gold)
 * Tertiary:  #3b82f6 (Liturgical Azure)
 */
export const ctkcTheme: ThemeConfig = {
  token: {
    colorPrimary: '#161b2e',
    colorInfo: '#3b82f6',
    colorSuccess: '#10b981',
    colorWarning: '#f59e0b',
    colorError: '#ba1a1a',

    colorBgBase: '#f4f6fa',
    colorBgContainer: '#ffffff',
    colorBgElevated: '#ffffff',

    colorBorder: '#e5e9f2',
    colorBorderSecondary: '#edf1f8',

    colorText: '#172033',
    colorTextSecondary: '#64748b',
    colorTextTertiary: '#94a3b8',
    colorTextQuaternary: '#cbd5e1',

    borderRadius: 8,
    fontFamily: '"Inter", system-ui, sans-serif',
    fontSize: 14,
    controlHeight: 40,
    wireframe: false,
  },
  components: {
    Layout: {
      bodyBg: '#f4f6fa',
      headerBg: 'transparent',
      siderBg: 'transparent',
      triggerBg: '#161b2e',
    },
    Menu: {
      darkItemBg: 'transparent',
      darkSubMenuItemBg: 'transparent',
      itemSelectedBg: '#161b2e',
      itemSelectedColor: '#ffffff',
      itemColor: '#64748b',
      itemHoverBg: '#f4f6fa',
      itemHoverColor: '#172033',
      itemBorderRadius: 8,
    },
    Table: {
      headerBg: '#f4f6fa',
      rowHoverBg: '#f8fafc',
      borderColor: '#edf1f8',
    },
    Card: {
      colorBgContainer: '#ffffff',
    },
    Input: {
      colorBgContainer: '#ffffff',
      activeBorderColor: '#161b2e',
      hoverBorderColor: '#94a3b8',
      activeShadow: '0 0 0 3px rgba(22, 27, 46, 0.10)',
    },
    Select: {
      colorBgContainer: '#ffffff',
      optionSelectedBg: '#f4f6fa',
    },
    DatePicker: {
      colorBgContainer: '#ffffff',
    },
    Button: {
      primaryShadow: 'none',
      defaultShadow: 'none',
      colorPrimaryHover: '#252c43',
    },
    Tag: {
      defaultBg: '#edf1f8',
      defaultColor: '#161b2e',
    },
    Tabs: {
      inkBarColor: '#c59b27',
      itemActiveColor: '#161b2e',
      itemSelectedColor: '#161b2e',
      itemHoverColor: '#161b2e',
    },
    Descriptions: {
      labelBg: '#f4f6fa',
    },
  },
}

export const colors = {
  primary: '#161b2e',
  primaryHover: '#252c43',
  gold: '#d4a340',
  goldContainer: '#f5c868',
  azure: '#3b82f6',
  surface: '#f4f6fa',
  surfaceLow: '#f0f3f8',
  surfaceContainer: '#e9eef6',
  surfaceHigh: '#e5e9f2',
  surfaceHighest: '#dce2ec',
  onSurface: '#172033',
  onSurfaceVariant: '#64748b',
  outline: '#94a3b8',
  outlineVariant: '#cbd5e1',
  success: '#10b981',
  successBg: '#ecfdf5',
  successText: '#065f46',
  warning: '#f59e0b',
  error: '#ba1a1a',
  errorBg: '#ffdad6',
  systemBg: 'rgba(30, 34, 56, 0.06)',
  systemBorder: 'rgba(30, 34, 56, 0.15)',
  systemText: '#595d76',
} as const
