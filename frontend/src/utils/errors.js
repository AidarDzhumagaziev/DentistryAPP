const errorMessages = {
    400: 'Некорректные данные',
    401: 'Необходимо авторизоваться',
    403: 'Недостаточно прав для выполнения операции',
    404: 'Запрашиваемые данные не найдены',
    409: 'Конфликт данных',
    422: 'Проверьте правильность заполнения полей',
    429: 'Слишком много запросов. Попробуйте позже',
    500: 'Внутренняя ошибка сервера',
    502: 'Сервер временно недоступен',
    503: 'Сервис временно недоступен',
    504: 'Превышено время ожидания ответа сервера',
};

export function getErrorMessage(error, fallback = 'Произошла ошибка') {
    if (error instanceof TypeError) {
        return 'Не удалось подключиться к серверу';
    }

    if (error.name === 'AbortError') {
        return 'Запрос был отменён';
    }

    if (error.status && errorMessages[error.status]) {
        return errorMessages[error.status];
    }

    return fallback;
}

export async function handleResponse(response) {
    const data = await response.json().catch(() => null);

    if (!response.ok) {
        const error = new Error('Ошибка запроса');

        error.status = response.status;
        error.detail = data?.detail;

        throw error;
    }

    if (response.status === 204) {
        return null;
    }

    if (data === null) {
        throw new Error('Некорректный ответ сервера');
    }

    return data;
}