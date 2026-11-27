import React from 'react';
import { Link as RouterLink } from 'react-router-dom';

export default function Link({ href, to, children, className, ...props }) {
  const target = href || to || '#';
  if (target.startsWith('http') || target === '#') {
    return (
      <a href={target} className={className} {...props}>
        {children}
      </a>
    );
  }
  return (
    <RouterLink to={target} className={className} {...props}>
      {children}
    </RouterLink>
  );
}
