import React from 'react';
import { Business } from '../types/business';
import { csvExportService } from '../services/csvExportService';

interface ExportButtonProps {
  businesses: Business[];
  category: string;
  location: string;
}

export const ExportButton: React.FC<ExportButtonProps> = ({ businesses, category, location }) => {
  const handleExport = () => {
    try {
      const csvContent = csvExportService.generateCSV(businesses);
      csvExportService.downloadCSV(csvContent, category, location);
    } catch (error) {
      alert(`Export failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  if (businesses.length === 0) {
    return null;
  }

  return (
    <button className="export-btn" onClick={handleExport}>
      📥 Export as CSV
    </button>
  );
};
