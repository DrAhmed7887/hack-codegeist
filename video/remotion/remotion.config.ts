import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('png'); // png frames -> limited-range yuv420p (jpeg frames produced yuvj420p)
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer('angle');
Config.setConcurrency(4);
