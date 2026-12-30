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
  midnight: { name: 'Midnight', bg: '#0c1030', panel: '#161c48', panel2: '#212a63', line: '#3a478f', ink: '#f0f3ff', dim: '#aab4e6', hot: '#8f7bff', good: '#6fe0b0', bad: '#ff6480', info: '#ffd866', light: '#b9c4f2', dark: '#4a5aae', rim: '#1a2256', white: '#ffffff', whiteTrim: '#a99cff', black: '#151a40', blackTrim: '#ff9ecb' },
  arcade: { name: 'Arcade', bg: '#170a24', panel: '#25123a', panel2: '#351b52', line: '#5c2f8a', ink: '#fdf0ff', dim: '#c9a5e6', hot: '#ff3ea5', good: '#4df0a0', bad: '#ff5560', info: '#ffe600', light: '#7fe8f0', dark: '#6b3fd4', rim: '#2c1448', white: '#fdfcff', whiteTrim: '#ff3ea5', black: '#1c0c33', blackTrim: '#00e5ff' },
  frost: { name: 'Frost', bg: '#10242f', panel: '#193543', panel2: '#234757', line: '#3d6c80', ink: '#f2fcff', dim: '#a5cbd9', hot: '#ff9270', good: '#86e8a8', bad: '#ff6b78', info: '#ffe08a', light: '#e6f6fb', dark: '#7db4cb', rim: '#1f4252', white: '#ffffff', whiteTrim: '#8fd3ee', black: '#17384a', blackTrim: '#b8f0ff' },
  meadow: { name: 'Meadow', bg: '#17301f', panel: '#20402a', panel2: '#2c5438', line: '#4a7d57', ink: '#f6fff0', dim: '#afd3b0', hot: '#ffb347', good: '#9be86a', bad: '#ff8577', info: '#ffe27a', light: '#f4ecc2', dark: '#6fa657', rim: '#264a31', white: '#fffdf0', whiteTrim: '#ffc46b', black: '#2a3b2a', blackTrim: '#ff8f6b' },
  volcano: { name: 'Volcano', bg: '#170c0a', panel: '#271512', panel2: '#3a1f19', line: '#6b372a', ink: '#fff1e6', dim: '#d9a994', hot: '#ff5a1f', good: '#93dd62', bad: '#ff5252', info: '#ffcb3d', light: '#d9a58c', dark: '#8f4433', rim: '#2d1511', white: '#ffeeda', whiteTrim: '#ff7a2e', black: '#1a1012', blackTrim: '#ff5a1f' },
  royal: { name: 'Royal', bg: '#1f1230', panel: '#2d1b45', panel2: '#3e275d', line: '#6a4b94', ink: '#fff8e8', dim: '#cdb6e3', hot: '#f2b632', good: '#80dd8c', bad: '#ff6478', info: '#ffd970', light: '#efe0b8', dark: '#7a4fa8', rim: '#36204f', white: '#fffaf0', whiteTrim: '#f2b632', black: '#2a1742', blackTrim: '#f2b632' },
}
