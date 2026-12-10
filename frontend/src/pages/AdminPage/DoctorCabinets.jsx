import { useEffect, useState } from 'react';
import { authFetch, getJson } from '../../api/client';
import { getErrorMessage, handleResponse } from '../../utils/errors';
import styles from './AdminPage.module.css';

const cabinetTypes = new Map([
    ['терапевт', 'general'],
    ['гигиенист', 'general'],
    ['хирург', 'surgical'],
    ['рентгенолог', 'roentgen'],
]);

export default function DoctorCabinets({ doctorId, specializations }) {

    const [cabinets, setCabinets] = useState([]);
    const [selectedIds, setSelectedIds] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState(null);
    const [saved, setSaved] = useState(false);
    const url = `/api/v1/doctors/${doctorId}/cabinets/`;
    const allowedTypes = specializations.map(({ specialization }) =>
        cabinetTypes.get(specialization.name.trim().toLowerCase())
    );
    const availableCabinets = cabinets.filter((cabinet) =>
        allowedTypes.includes(cabinet.type)
    );

    useEffect(() => {
        let ignore = false;

        Promise.all([
            getJson('/api/v1/cabinets/'),
            authFetch(url).then(handleResponse),
        ])
            .then(([list, assignment]) => {
                if (ignore) return;
                setCabinets(list);
                setSelectedIds(assignment.cabinet_ids);
            })
            .catch((err) => {
                if (!ignore) {
                    setError(getErrorMessage(err, 'Не удалось загрузить кабинеты врача'));
                }
            });

        return () => {
            ignore = true;
        };
    }, [url]);

    function toggleCabinet(id) {
        setSaved(false);
        setError(null);
        setSelectedIds((ids) =>
            ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]
        );
    }

    async function saveCabinets(event) {
        event.preventDefault();
        if (isSaving || selectedIds === null) return;

        setIsSaving(true);
        setError(null);
        setSaved(false);

        try {
            const response = await authFetch(url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ cabinet_ids: selectedIds }),
            });
            const assignment = await handleResponse(response);
            setSelectedIds(assignment.cabinet_ids);
            setSaved(true);
        } catch (err) {
            setError(err.status === 409
                ? 'Не удалось изменить привязку. Проверьте расписание врача.'
                : getErrorMessage(err, 'Не удалось сохранить кабинеты врача'));
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <form className={styles.formCard} onSubmit={saveCabinets}>
            <h2>Разрешённые кабинеты</h2>

            {error && <p className="errorMessage" role="alert">{error}</p>}
            {saved && <p role="status">Кабинеты сохранены.</p>}

            {selectedIds === null ? (
                !error && <p role="status">Загружаем кабинеты…</p>
            ) : (
                <>
                    {availableCabinets.length === 0 && <p>Подходящих кабинетов нет.</p>}
                    {availableCabinets.map((cabinet) => (
                        <label key={cabinet.id} className={styles.field}>
                            <input
                                type="checkbox"
                                checked={selectedIds.includes(cabinet.id)}
                                disabled={isSaving}
                                onChange={() => toggleCabinet(cabinet.id)}
                            />
                            Кабинет №{cabinet.number}
                        </label>
                    ))}
                    <button type="submit" disabled={isSaving}>
                        {isSaving ? 'Сохраняем…' : 'Сохранить кабинеты'}
                    </button>
                </>
            )}
        </form>
    );
}