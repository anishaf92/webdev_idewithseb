import type { FileMap } from './types';

export const STARTER_FILES: FileMap = {
  'index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>My Project</title>
  <link rel="stylesheet" href="css/style.css" />
</head>
<body>
  <h1>Hello World</h1>

  <script src="js/app.js"></script>
</body>
</html>
`,
  'css/style.css': `* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: system-ui, -apple-system, sans-serif;
}
`,
  'js/app.js': `// Write your JavaScript here
 // Use this URL to get data: https://dummyjson.com/recipes?limit=10&skip=10&select=name,servings,image
`,
};
