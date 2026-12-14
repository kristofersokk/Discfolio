process.env.PORT ||= '47183';

if (process.argv[2] === 'dev') {
    await import('next/dist/bin/next');
} else if (process.argv[2] === 'start') {
    await import('../.next/standalone/server.js');
} else {
    throw new Error('Expected dev or start');
}
