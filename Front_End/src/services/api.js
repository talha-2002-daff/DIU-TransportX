
const API_BASE_URL = "/api"; //Send the API request to the same origin from which the frontend was loaded.

async function apiRequest(endpoint, options = {}) {
    const headers = {
        "Content-Type": "application/json",
        ...options.headers
    };

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers: headers,
        credentials: "include"
    });

    let result;

    try {
        result = await response.json();
    } catch (error) {
        error.status = response.status;
        throw error;
    }

    if (!response.ok) {
        const error = new Error(
            result.message || "Something went wrong with the request"
        );

        error.status = response.status;
        throw error;
    }

    return result;
}

export { API_BASE_URL, apiRequest };
