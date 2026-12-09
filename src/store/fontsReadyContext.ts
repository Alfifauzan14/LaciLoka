import { createContext, useContext } from 'react';

export const FontsReadyContext = createContext<boolean>(true);

export function useAppFontsReady(): boolean {
  return useContext(FontsReadyContext);
}
