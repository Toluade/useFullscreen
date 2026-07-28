# useFullscreen

[![NPM](https://img.shields.io/npm/v/@toluade/use-fullscreen.svg)](https://www.npmjs.com/package/@toluade/use-fullscreen)

A React hook that allows toggling between fullscreen mode and normal mode in a web application. The `useFullScreen` hook returns an object containing the following:

- `toggleFullScreen`
- `exitFullscreen`
- `isFullScreen`

Works with React 18 and 19. TypeScript types are included.

> _Note: When screen lock is supported, the screen stays awake when in fullscreen mode._

## Install

npm

```sh
npm i @toluade/use-fullscreen --save
```

yarn

```sh
yarn add @toluade/use-fullscreen
```

`react` is a peer dependency, so the hook uses whichever version your app already has.

## Props

| Prop        | Description                                                | Type   |
| ----------- | ---------------------------------------------------------- | ------ |
| containerId | The `id` of the element to be set to fullscreen. Required. | string |

## toggleFullScreen

```js
const { toggleFullScreen } = useFullScreen(containerId);
```

- `toggleFullScreen(e?: MouseEvent | null) => void`
  - This function toggles the element whose `id` is passed to the `useFullScreen` hook between fullscreen mode and normal mode. When an event is passed, its propagation is stopped.

## exitFullscreen

```js
const { exitFullscreen } = useFullScreen(containerId);
```

- `exitFullscreen() => void`
  - This function exits fullscreen mode.

## isFullScreen

```js
const { isFullScreen } = useFullScreen(containerId);
```

- `isFullScreen: boolean`
  - Returns `true` when in fullscreen mode and `false` when in normal mode.
  - This tracks the browser's actual fullscreen state, so it also updates when the user leaves fullscreen without your UI — by pressing <kbd>Esc</kbd>, for example.

## Example Usage

```jsx
import useFullScreen from "@toluade/use-fullscreen";

const containerId = "container";

function App() {
  const { toggleFullScreen, isFullScreen, exitFullscreen } =
    useFullScreen(containerId);

  return (
    <div id={containerId}>
      <button onClick={toggleFullScreen}>Toggle Fullscreen</button>
      {isFullScreen ? <p>Fullscreen mode</p> : <p>Normal mode</p>}
      <button onClick={exitFullscreen}>Exit Fullscreen</button>
    </div>
  );
}
```

```jsx
import useFullScreen from "@toluade/use-fullscreen";

const containerId = "container";

function App() {
  const { toggleFullScreen, isFullScreen } = useFullScreen(containerId);

  return (
    <div id={containerId} onDoubleClick={(e) => toggleFullScreen(e)}>
      <p>{isFullScreen ? "Fullscreen Mode" : "Normal mode"}</p>
    </div>
  );
}
```

## Troubleshooting

**Nothing happens when I call `toggleFullScreen`.**

Browsers only grant fullscreen from a user gesture, so call it from an event handler such as `onClick` or `onDoubleClick` — not from an effect or a timeout.

**`isFullScreen` stays `false`.**

Check that an element with the `containerId` you passed is actually in the document when the hook runs. If no element matches, the request is skipped silently.

## License

MIT © [Toluade](https://github.com/Toluade)
