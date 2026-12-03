const webpack = require('webpack')
const { merge } = require('webpack-merge')
const ForkTsCheckerWebpackPlugin = require('fork-ts-checker-webpack-plugin')
const CopyPlugin = require('copy-webpack-plugin')

const baseConfig = require('./webpack.base.config')

// Build for the installed Electron version (major.minor)
const ELECTRON_VERSION = require('electron/package.json').version.replace(/^(\d+\.\d+).*$/, '$1')

module.exports = merge(baseConfig, {
    target: `electron${ELECTRON_VERSION}-main`,
    entry: {
        main: './src/main/main.ts'
    },
    module: {
        rules: [
            {
                test: /\.tsx?$/,
                exclude: /node_modules/,
                loader: 'babel-loader',
                options: {
                    cacheDirectory: true,
                    babelrc: false,
                    presets: [
                        ['@babel/preset-env', { targets: { electron: ELECTRON_VERSION } }],
                        '@babel/preset-typescript'
                    ],
                    plugins: [['@babel/plugin-transform-class-properties', { loose: true }]]
                }
            },
            {
                test: /\.node$/,
                use: 'node-loader'
            }
        ]
    },
    plugins: [
        new ForkTsCheckerWebpackPlugin(),
        new CopyPlugin({
            patterns: [
                {
                    from: 'node_modules/space-eye-icons/dist',
                    to: 'icons'
                }
            ]
        }),
        // Suppresses warning about NodeRT dependency being used as an expression
        new webpack.ContextReplacementPlugin(
            /@nodert-win10-rs3/
        )
    ]
})
