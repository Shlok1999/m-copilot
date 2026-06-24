export async function askAI(
    message: string
) {

    const response =
        await fetch(
            "http://192.168.11.119:3000/chat",
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json",
                },

                body: JSON.stringify({
                    message,
                }),
            }
        );

    return response.json();
}