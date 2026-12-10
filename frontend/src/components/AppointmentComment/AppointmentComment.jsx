import { useEffect, useState } from 'react';
import { authFetch } from '../../api/client';
import styles from './AppointmentComment.module.css';
import { getErrorMessage, handleResponse } from '../../utils/errors';

export default function AppointmentComment({ appointmentId, editable = false }) {
    const [comment, setComment] = useState(undefined);
    const [error, setError] = useState(null);
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [draft, setDraft] = useState('');

    useEffect(() => {
        let ignore = false;
        setComment(undefined);
        setError(null);

        authFetch(`/api/v1/appointments/${appointmentId}/comment/`)
            .then((response) =>
                response.status === 404 ? null : handleResponse(response)
            )
            .then((data) => {
                if (!ignore) setComment(data);
            })
            .catch((err) => {
                if (!ignore) {
                    setError(getErrorMessage(err, 'Не удалось загрузить комментарий'));
                }
            });

        return () => {
            ignore = true;
        };
    }, [appointmentId]);

    async function saveComment(event) {
        event.preventDefault();
        const text = draft.trim();
        if (!text || isSaving) return;

        setIsSaving(true);
        setError(null);

        try {
            const response = await authFetch(
                `/api/v1/appointments/${appointmentId}/comment/`,
                {
                    method: comment === null ? 'POST' : 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text }),
                }
            );
            setComment(await handleResponse(response));
            setIsEditing(false);
        } catch (err) {
            setError(err.status === 409
                ? 'Не удалось сохранить комментарий. Обновите страницу и попробуйте снова.'
                : getErrorMessage(err, 'Не удалось сохранить комментарий'));
        } finally {
            setIsSaving(false);
        }
    }

    if (comment === undefined) {
        return error
            ? <p className="errorMessage" role="alert">{error}</p>
            : <p role="status">Загружаем комментарий…</p>;
    }

    if (editable && isEditing) {
        return (
<form className={styles.form} onSubmit={saveComment}>
    <label className={styles.field}>
        <span>Комментарий после приёма</span>
        <textarea
            rows={4}
            placeholder="Расскажите, как прошёл приём"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={isSaving}
        />
    </label>

    {error && <p className="errorMessage" role="alert">{error}</p>}

    <div className={styles.actions}>
        <button type="submit" disabled={isSaving || !draft.trim()}>
            {isSaving ? 'Сохраняем…' : 'Сохранить комментарий'}
        </button>
        <button
            type="button"
            className="secondary"
            disabled={isSaving}
            onClick={() => {
                setIsEditing(false);
                setError(null);
            }}
        >
            Отмена
        </button>
    </div>
</form>
        );
    }

    return (
        <div>
            {comment && (
                <p><strong>Комментарий пациента:</strong> {comment.text}</p>
            )}
            {editable && (
                <button type="button" onClick={() => {
                    setDraft(comment?.text ?? '');
                    setIsEditing(true);
                }}>
                    {comment ? 'Изменить комментарий' : 'Оставить комментарий'}
                </button>
            )}
        </div>
    );
}