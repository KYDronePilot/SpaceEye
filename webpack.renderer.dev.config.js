const { merge } = require('webpack-merge')

const baseConfig = require('./webpack.renderer.config')

module.exports = merge(baseConfig, {
    resolve: {
        alias: {
            'react-dom': '@hot-loader/react-dom'
        }
    },
    stats: 'errors-only',
    devServer: {
        host: 'localhost',
        port: 2003,
        compress: true,
        hot: true,
        headers: { 'Access-Control-Allow-Origin': '*' },
        historyApiFallback: {
            verbose: true,
            disableDotRule: false
        }
    }
})
