export interface Palette {
  name: string
  bg: string; panel: string; panel2: string; line: string; ink: string; dim: string
  hot: string; good: string; bad: string; info: string
  light: string; dark: string; rim: string
  white: string; whiteTrim: string; black: string; blackTrim: string
}
export const PALETTES: Record<string, Palette> = {
  ember: {
    name: 'Ember', bg: '#1f0f16', panel: '#2e1820', panel2: '#40222b', line: '#66353c', ink: '#ffeeda', dim: '#d3a99b',
    hot: '#ff6a3d', good: '#7fd66b', bad: '#ff4d5e', info: '#ffc14d',
    light: '#eab98a', dark: '#a9503f', rim: '#4a2027', white: '#fff3dc', whiteTrim: '#ff9d5c', black: '#3a2130', blackTrim: '#ff5d49',
  },
  reef: {
    name: 'Reef', bg: '#062a30', panel: '#0c3b42', panel2: '#125059', line: '#23717a', ink: '#eafff4', dim: '#9accc3',
    hot: '#ff7d6b', good: '#8fe36b', bad: '#ff5a6a', info: '#ffd35c',
    light: '#bfe5cf', dark: '#2f8f8b', rim: '#0b444b', white: '#fffaf0', whiteTrim: '#ff9b85', black: '#0b2f45', blackTrim: '#ffcf5c',
  },
  pocket: {
    name: 'Pocket', bg: '#1c2a14', panel: '#28391c', panel2: '#364c25', line: '#557238', ink: '#f0f8cf', dim: '#b7c98a',
    hot: '#d8e84f', good: '#a4e05a', bad: '#ff7a5c', info: '#f5d76a',
    light: '#c4d182', dark: '#6f8c3f', rim: '#30451f', white: '#f8ffd8', whiteTrim: '#a8c04c', black: '#1a2c14', blackTrim: '#8fb543',
  },
  bubble: {
    name: 'Bubblegum', bg: '#3a1030', panel: '#4c1a40', panel2: '#632553', line: '#8c3b75', ink: '#fff0f7', dim: '#e2aacb',
    hot: '#ff5fa2', good: '#6fe0a8', bad: '#ff5a5a', info: '#ffe066',
    light: '#ffd3e2', dark: '#d0649a', rim: '#5c1f4b', white: '#ffffff', whiteTrim: '#ff9fc6', black: '#45173f', blackTrim: '#7fe3e0',
  },
}
