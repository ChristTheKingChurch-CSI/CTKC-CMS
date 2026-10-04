import type { ThemeConfig } from 'antd'

/**
 * Sanctuary Grace – light parish admin theme.
 * Primary:   #1e2238 (Deep Sanctuary Navy)
 * Secondary: #c59b27 (Sacred Gold)
 * Tertiary:  #3b82f6 (Liturgical Azure)
 */
export const ctkcTheme: ThemeConfig = {
  token: {
    colorPrimary: '#1e2238',
    colorInfo: '#3b82f6',
    colorSuccess: '#10b981',
    colorWarning: '#f59e0b',
    colorError: '#ba1a1a',

    colorBgBase: '#f8f9ff',
    colorBgContainer: '#ffffff',
    colorBgElevated: '#ffffff',

    colorBorder: '#c7c5cd',
    colorBorderSecondary: '#e5eeff',

    colorText: '#0b1c30',
    colorTextSecondary: '#46464d',
    colorTextTertiary: '#77767e',
    colorTextQuaternary: '#c7c5cd',

    borderRadius: 8,
    fontFamily: '"Inter", system-ui, sans-serif',
    fontSize: 14,
    controlHeight: 40,
    wireframe: false,
  },
  components: {
    Layout: {
      bodyBg: '#f8f9ff',
      headerBg: 'transparent',
      siderBg: '#1e2238',
      triggerBg: '#2a304f',
    },
    Menu: {
      darkItemBg: 'transparent',
      darkSubMenuItemBg: 'transparent',
      darkItemSelectedBg: 'rgba(255,255,255,0.12)',
      darkItemSelectedColor: '#ffffff',
      darkItemColor: '#c2c5e2',
      darkItemHoverBg: 'rgba(255,255,255,0.07)',
      darkItemHoverColor: '#ffffff',
      itemBorderRadius: 8,
    },
    Table: {
      headerBg: '#eff4ff',
      rowHoverBg: '#eff4ff',
      borderColor: '#e5eeff',
    },
    Card: {
      colorBgContainer: '#ffffff',
    },
    Input: {
      colorBgContainer: '#ffffff',
      activeBorderColor: '#1e2238',
      hoverBorderColor: '#595d76',
      activeShadow: '0 0 0 3px rgba(30, 34, 56, 0.10)',
    },
    Select: {
      colorBgContainer: '#ffffff',
      optionSelectedBg: '#e5eeff',
    },
    DatePicker: {
      colorBgContainer: '#ffffff',
    },
    Button: {
      primaryShadow: 'none',
      defaultShadow: 'none',
      colorPrimaryHover: '#2a304f',
    },
    Tag: {
      defaultBg: '#e5eeff',
      defaultColor: '#1e2238',
    },
    Tabs: {
      inkBarColor: '#c59b27',
      itemActiveColor: '#1e2238',
      itemSelectedColor: '#1e2238',
      itemHoverColor: '#1e2238',
    },
    Descriptions: {
      labelBg: '#eff4ff',
    },
  },
}

export const colors = {
  primary: '#1e2238',
  primaryHover: '#2a304f',
  gold: '#c59b27',
  goldContainer: '#fece57',
  azure: '#3b82f6',
  surface: '#f8f9ff',
  surfaceLow: '#eff4ff',
  surfaceContainer: '#e5eeff',
  surfaceHigh: '#dce9ff',
  surfaceHighest: '#d3e4fe',
  onSurface: '#0b1c30',
  onSurfaceVariant: '#46464d',
  outline: '#77767e',
  outlineVariant: '#c7c5cd',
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
