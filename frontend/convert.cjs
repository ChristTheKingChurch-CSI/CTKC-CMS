const fs = require('fs');

const files = [
  {
    htmlFile: 'C:\\Users\\Nesan Daniel A\\.gemini\\antigravity-ide\\brain\\102ea69c-3d28-4f4f-9eff-0b187d9a28d1\\.system_generated\\steps\\102\\content.md',
    reactFile: 'd:\\CTKC-CMS\\frontend\\src\\pages\\FamilyFormPage.tsx',
    compName: 'FamilyFormPage'
  },
  {
    htmlFile: 'C:\\Users\\Nesan Daniel A\\.gemini\\antigravity-ide\\brain\\102ea69c-3d28-4f4f-9eff-0b187d9a28d1\\.system_generated\\steps\\108\\content.md',
    reactFile: 'd:\\CTKC-CMS\\frontend\\src\\pages\\ReceiptFlowPage.tsx',
    compName: 'ReceiptFlowPage'
  },
  {
    htmlFile: 'C:\\Users\\Nesan Daniel A\\.gemini\\antigravity-ide\\brain\\102ea69c-3d28-4f4f-9eff-0b187d9a28d1\\.system_generated\\steps\\114\\content.md',
    reactFile: 'd:\\CTKC-CMS\\frontend\\src\\pages\\FamilyDetailPage.tsx',
    compName: 'FamilyDetailPage'
  }
];

function htmlToJsx(html) {
  let jsx = html;
  
  // Basic JSX replacements
  jsx = jsx.replace(/class=/g, 'className=');
  jsx = jsx.replace(/for=/g, 'htmlFor=');
  jsx = jsx.replace(/tabindex=/g, 'tabIndex=');
  jsx = jsx.replace(/readonly=""/g, 'readOnly={true}');
  jsx = jsx.replace(/required=""/g, 'required={true}');
  jsx = jsx.replace(/checked=""/g, 'defaultChecked={true}');
  jsx = jsx.replace(/selected=""/g, 'selected={true}');
  jsx = jsx.replace(/disabled=""/g, 'disabled={true}');
  jsx = jsx.replace(/multiple=""/g, 'multiple={true}');
  jsx = jsx.replace(/min="([^"]*)"/g, 'min={$1}');
  jsx = jsx.replace(/rows="([^"]*)"/g, 'rows={$1}');
  jsx = jsx.replace(/colspan="([^"]*)"/g, 'colSpan={$1}');
  
  // Remove script tags entirely
  jsx = jsx.replace(/<script[\s\S]*?<\/script>/gi, '');
  
  // Convert style strings to empty or objects (e.g., style="width: 100%")
  jsx = jsx.replace(/style="[^"]*"/g, '');
  
  // Convert inline event handlers to empty
  jsx = jsx.replace(/\son[a-z]+="[^"]*"/gi, '');
  
  // Close unclosed tags
  jsx = jsx.replace(/<input([^>]*?[^\/])>/g, '<input$1 />');
  jsx = jsx.replace(/<img([^>]*?[^\/])>/g, '<img$1 />');
  jsx = jsx.replace(/<hr([^>]*?[^\/])>/g, '<hr$1 />');
  jsx = jsx.replace(/<br([^>]*?[^\/])>/g, '<br$1 />');
  
  // Fix multiple self-close issues just in case
  jsx = jsx.replace(/\/\s*\/>/g, '/>');

  // Remove html comments
  jsx = jsx.replace(/<!--[\s\S]*?-->/g, '');
  
  return jsx;
}

for (const file of files) {
  const content = fs.readFileSync(file.htmlFile, 'utf8');
  const mainMatch = content.match(/<main[^>]*>([\s\S]*?)<\/main>/);
  if (!mainMatch) {
    console.log('No main tag found in ' + file.htmlFile);
    continue;
  }
  
  let innerHtml = mainMatch[1];
  let jsx = htmlToJsx(innerHtml);
  
  const reactCode = `// @ts-nocheck
import React from 'react';

export function ${file.compName}() {
  return (
    <div className="w-full">
      ${jsx}
    </div>
  );
}
`;

  fs.writeFileSync(file.reactFile, reactCode, 'utf8');
  console.log('Wrote ' + file.reactFile);
}
