const express = require("express");
const path = require("path");

const app = express();
const token = process.env.TOKEN;
const id = process.env.ID;
const key = process.env.PASSWORD;
const headers = new Headers();
headers.set("Authorization", `Bearer ${token}`);

app.use(express.static("public"));
app.use(express.text());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

async function requestLiveURL(res) {
    const url = `https://api.cloudflare.com/client/v4/accounts/${id}/browser-rendering/devtools/browser?keep_alive=600000&targets=true`;
    const request = await fetch(url, { method: "post", headers: headers });
    try {
        const json = await request.json();
        return json;
    } catch (error) {
        let errorA;
        if (error == `SyntaxError: Unexpected token 'R', "Rate limit exceeded" is not valid JSON`) {
            errorA = "Too many requests to Live View API!";
        } else if (error == `SyntaxError: Unexpected token 'N', "Not found" is not valid JSON`) {
            errorA = "Internal error: could not find Cloudflare API!";
        } else {
            errorA = error;
        }



        return res.send(`
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Public+Sans:ital,wght@0,100..900;1,100..900&display=swap"
        rel="stylesheet">
    <link type="text/css" rel="stylesheet" href="/style.css">
            <title>Error</title>
        </head>
        <body>
        <p>${errorA}</p>
        </body>
        `)
    }
}

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "/pages/index.html"));
});

app.post("/session", async (req, res) => {
    const { url, pass } = req.body;
    if (pass == key) {
        // Authorized:
        const information = await requestLiveURL(res);
        if (!information || !information.targets || !information.targets[0]) {
            return res.status(500).send("Failed to acquire a browser rendering session from Cloudflare.");
        }
        const body = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Document</title>
        </head>
        <body>
        <script>
        ${window.open(information.targets[0].devtoolsFrontendUrl, "T1", "popup=true,width=600,height=600,top=100,left=100")}
        ${document.addEventListener("visibilitychange", async (ev) => {
            navigator.sendBeacon(window.location.hostname + "/session-end", information.sessionID);
            ev.preventDefault();
        })}
        </script>
        </body>
        </html>
        `;
        res.send(body);
    } else {
        res.sendStatus(403);
    }
});

app.post("/session-end", async (req, res) => {
    const sessionID = req.body;
    const url = `https://api.cloudflare.com/client/v4/accounts/${id}/browser-rendering/devtools/browser/${sessionID}`;
    const request = await fetch(url, { method: "delete", headers: headers });
    res.status(204).end();
});

app.listen(3000);