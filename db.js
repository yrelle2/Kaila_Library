const mongoose = require('mongoose');

module.exports = {
    connectToDb: (cb) => {
        mongoose.connect('mongodb://localhost:27017/library', {
            useNewUrlParser: true,
            useUnifiedTopology: true
        })
        .then(() => {
            console.log('Connected to MongoDB');
            cb();
        })
        .catch((err) => {
            console.error('Connection error:', err);
            cb(err);
        });
    },
    getDb: () => mongoose.connection
};