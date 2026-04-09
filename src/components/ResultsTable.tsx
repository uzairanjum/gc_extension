import React from 'react';
import { Business } from '../types/business';

interface ResultsTableProps {
  businesses: Business[];
}

export const ResultsTable: React.FC<ResultsTableProps> = ({ businesses }) => {
  if (businesses.length === 0) {
    return null;
  }

  return (
    <div className="results-container">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Rating</th>
            <th>Reviews</th>
            <th>Phone</th>
            <th>Website</th>
          </tr>
        </thead>
        <tbody>
          {businesses.map((business, index) => (
            <tr key={index}>
              <td title={business.name}>{truncateText(business.name, 20)}</td>
              <td>{business.rating ? business.rating.toFixed(1) : 'N/A'}</td>
              <td>{business.reviewCount ?? 'N/A'}</td>
              <td>
                {business.phone ? (
                  <a href={`tel:${business.phone}`} title={business.phone}>
                    {truncateText(business.phone, 12)}
                  </a>
                ) : (
                  'N/A'
                )}
              </td>
              <td>
                {business.website ? (
                  <a href={business.website} target="_blank" rel="noopener noreferrer" title={business.website}>
                    Link
                  </a>
                ) : (
                  'N/A'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}
