# How Water Quality Forecasting Works
## Features
A forecasting model uses recent values of each parameter (lags of 1, 7, 14 and 30 days), rolling averages, rainfall, river flow, temperature and day of year seasonality. Upstream station readings also help predict downstream quality because polluted water travels downstream.
## Models
Baselines like seasonal naive, where tomorrow is predicted as the value seven days ago, are surprisingly strong for rivers. Ridge regression captures linear effects of rainfall and load. Tree ensembles such as random forests and extra trees capture non-linear interactions, for example turbidity exploding only when rainfall and monsoon combine. Models must be evaluated with a time based split, training on past years and testing on future months, never random shuffling, because random splits leak future information.
## Anomaly detection
Rolling z-score or isolation forest methods flag sudden deviations, such as a midnight industrial discharge, so authorities can inspect before the plume reaches the next city.
