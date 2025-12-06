import express from 'express';
import path from 'path';
import fs from 'fs';

export function mountStatic(app: express.Express) {
    // In production, serve the React app
    const clientDist = path.join(process.cwd(), '../client/dist');

    if (fs.existsSync(clientDist)) {
        app.use(express.static(clientDist));

        // Use Regex for catch-all to avoid Express 5 path-to-regexp string issues
        app.get(/^.*$/, (req, res, next) => {
            if (req.url.startsWith('/socket.io/')) {
                return next();
            }
            res.sendFile(path.join(clientDist, 'index.html'));
        });
    } else {
        console.log('Client build not found at ' + clientDist + ', skipping static file serving.');
    }
}
