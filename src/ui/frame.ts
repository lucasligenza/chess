import { createContext, type ComponentChildren } from 'preact'
/** Set while a screen is shown as one full page: board on top, words and buttons under it, nothing to scroll. */
export interface FrameInfo { title: string; dots?: ComponentChildren; back: () => void }
export const FrameCtx = createContext<FrameInfo | null>(null)
