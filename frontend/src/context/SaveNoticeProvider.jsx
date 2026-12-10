import { useCallback, useEffect, useState } from 'react';
import { SaveNoticeContext } from './useSaveNotice';
import styles from './SaveNoticeProvider.module.css';

export function SaveNoticeProvider({ children }) {
    const [notice, setNotice] = useState(null);

    const showSaveNotice = useCallback((message) => {
        setNotice({ message });
    }, []);

    useEffect(() => {
        if (!notice) return;

        const timer = setTimeout(() => setNotice(null), 3000);
        return () => clearTimeout(timer);
    }, [notice]);

    return (
        <SaveNoticeContext.Provider value={showSaveNotice}>
            {children}
            <div role="status">
                {notice && <div className={styles.toast}>{notice.message}</div>}
            </div>
        </SaveNoticeContext.Provider>
    );
}
