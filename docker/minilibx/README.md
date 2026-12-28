# minilibx image

One Docker image that builds and screenshots any MiniLibX project
(raycasters, fractal explorers, 2D games, wireframe viewers, ray tracers) on any machine, with no local X11 setup.

What is inside (Ubuntu 24.04):

- MiniLibX for Linux, pinned to `f07d00f`, installed as `/usr/local/lib/libmlx.a`
  and `/usr/local/include/mlx.h`. Source tree at `$MLX_DIR` (`/opt/minilibx-linux`).
- gcc, clang, make, X11/Xext/bsd dev headers, valgrind, norminette.
- Xvfb, xdotool, ImageMagick, ffmpeg for headless renders.
- `cc-compat`: gcc plus the flags that let 2021-era C code build on GCC 13 to 15.
- `mlx-shot`: run a program on a virtual screen and save a PNG or a GIF.

## Use

```bash
docker build -t minilibx .   # or: docker pull ghcr.io/manuel-software/minilibx

# Projects that link with plain -lmlx (fract-ol, so_long):
docker run --rm -v "$PWD:/src" minilibx make CC=cc-compat

# Projects that fetch MiniLibX into ./mlx (cub3D): point them at the baked copy
docker run --rm -v "$PWD:/src" minilibx make MLX_DIR=/opt/minilibx-linux

# Screenshot, and a GIF driven by keys and mouse (4 = scroll up)
docker run --rm -v "$PWD:/src" minilibx mlx-shot docs/shot.png -- ./fractol Mandelbrot
docker run --rm -v "$PWD:/src" minilibx \
  mlx-shot -s 1000x1000 -c "4@700,350 4@700,350 4@700,350" docs/zoom.gif -- ./fractol Mandelbrot
docker run --rm -v "$PWD:/src" minilibx \
  mlx-shot -n cub3d -k "w w w Right Right a d" docs/walk.gif -- ./cub3D maps/example.cub
```

## In GitHub Actions

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    container: ghcr.io/manuel-software/minilibx:latest
    steps:
      - uses: actions/checkout@v4
      - run: make CC=cc-compat
      - run: mlx-shot docs/assets/screenshot.png -- ./fractol Mandelbrot
      - uses: actions/upload-artifact@v4
        with: { name: screenshot, path: docs/assets/screenshot.png }
```

## Notes learned the hard way

- MiniLibX windows set no `_NET_WM_PID`, so `mlx-shot` finds the window by title
  (`-n`), not by process id.
- GCC 15 defaults to C23, where MiniLibX's `int (*f)()` means "takes no args";
  build with `-std=gnu17` (`cc-compat` does).
- Ubuntu's fortified libc turns an ignored `write()` result into a warning, and
  `-Werror` makes it fatal; `cc-compat` silences only that warning.
- A project's `fclean` that runs `rm -r $(MLX_DIR)` must not be pointed at
  `/opt/minilibx-linux` outside a throwaway container.
- Behind a TLS-intercepting proxy, pass the CA: `--secret id=extra_ca,src=ca.pem`.
