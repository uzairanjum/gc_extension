const path = require('path');
const CopyPlugin = require('copy-webpack-plugin');

module.exports = {
  devtool: false,           // CRITICAL: prevents CSP eval() error in Chrome extensions
  entry: {
    popup: './src/popup.tsx',
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].js',
  },
  module: {
    rules: [
      { test: /\.tsx?$/, use: 'ts-loader', exclude: /node_modules/ },
    ],
  },
  resolve: { extensions: ['.ts', '.tsx', '.js', '.jsx'] },
  plugins: [
    new CopyPlugin({
      patterns: [
        { from: 'public/manifest.json', to: 'manifest.json' },
        { from: 'public/popup.html',    to: 'popup.html'    },
        { from: 'public/icons',         to: 'icons'         },
      ],
    }),
  ],
};
