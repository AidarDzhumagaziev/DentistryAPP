import { createContext, useContext } from 'react';

export const SaveNoticeContext = createContext(null);

export function useSaveNotice() {
    return useContext(SaveNoticeContext);
}
